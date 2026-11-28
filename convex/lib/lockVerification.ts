import type { MutationCtx } from "../_generated/server";

type PasskeyAssertion = {
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
};

export type LockVerificationProof = {
  pinHash?: string;
  passkeyAssertion?: PasskeyAssertion;
};

function decodeBase64Url(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function toArrayBuffer(bytes: Uint8Array) {
  const buffer = new ArrayBuffer(bytes.length);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

function equalBytes(left: Uint8Array, right: Uint8Array) {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index] ^ right[index];
  }
  return difference === 0;
}

function derEcdsaToP1363(signature: Uint8Array) {
  if (signature.length === 64) return signature;
  if (signature[0] !== 0x30 || signature[1] !== signature.length - 2) {
    throw new Error("The passkey returned an invalid signature.");
  }
  let offset = 2;
  if (signature[offset++] !== 0x02) {
    throw new Error("The passkey returned an invalid signature.");
  }
  const rLength = signature[offset++];
  const r = signature.subarray(offset, offset + rLength);
  offset += rLength;
  if (signature[offset++] !== 0x02) {
    throw new Error("The passkey returned an invalid signature.");
  }
  const sLength = signature[offset++];
  const s = signature.subarray(offset, offset + sLength);
  if (offset + sLength !== signature.length) {
    throw new Error("The passkey returned an invalid signature.");
  }

  const raw = new Uint8Array(64);
  const rValue = r[0] === 0 ? r.subarray(1) : r;
  const sValue = s[0] === 0 ? s.subarray(1) : s;
  if (rValue.length > 32 || sValue.length > 32) {
    throw new Error("The passkey returned an invalid signature.");
  }
  raw.set(rValue, 32 - rValue.length);
  raw.set(sValue, 64 - sValue.length);
  return raw;
}

export async function verifyPinHashForUser(
  ctx: MutationCtx,
  userId: string,
  pinHash: string
) {
  const security = await ctx.db
    .query("userSecurity")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
  const now = Date.now();
  if (
    !security?.pinHash ||
    (security.pinLockedUntil !== undefined && security.pinLockedUntil > now)
  ) {
    return false;
  }
  if (pinHash === security.pinHash) {
    await ctx.db.patch(security._id, {
      failedPinAttempts: 0,
      pinLockedUntil: undefined,
    });
    return true;
  }
  const attempts = (security.failedPinAttempts ?? 0) + 1;
  await ctx.db.patch(security._id, {
    failedPinAttempts: attempts >= 5 ? 0 : attempts,
    pinLockedUntil: attempts >= 5 ? now + 60_000 : undefined,
  });
  return false;
}

export async function verifyPasskeyAssertion(
  ctx: MutationCtx,
  userId: string,
  target: string,
  assertion: PasskeyAssertion
) {
  const security = await ctx.db
    .query("userSecurity")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
  if (
    !security?.webauthnCredentialId ||
    !security.webauthnPublicKey ||
    security.webauthnAlgorithm === undefined ||
    security.webauthnChallenge === undefined ||
    security.webauthnChallengeTarget !== target ||
    security.webauthnChallengeCreatedAt === undefined ||
    security.webauthnChallengeOrigin === undefined ||
    security.webauthnChallengeRpId === undefined ||
    Date.now() - security.webauthnChallengeCreatedAt > 120_000
  ) {
    throw new Error("Your passkey verification expired. Please try again.");
  }
  if (assertion.credentialId !== security.webauthnCredentialId) {
    throw new Error("That passkey could not be verified.");
  }

  const clientDataBytes = decodeBase64Url(assertion.clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes)) as {
    type?: string;
    challenge?: string;
    origin?: string;
    crossOrigin?: boolean;
  };
  const expectedOrigin = security.webauthnChallengeOrigin;
  const expectedRpId = security.webauthnChallengeRpId;
  if (
    clientData.type !== "webauthn.get" ||
    clientData.challenge !== security.webauthnChallenge ||
    clientData.origin !== expectedOrigin ||
    clientData.crossOrigin === true
  ) {
    throw new Error("That passkey could not be verified.");
  }

  const authenticatorData = decodeBase64Url(assertion.authenticatorData);
  if (authenticatorData.length < 37) {
    throw new Error("The passkey returned incomplete verification data.");
  }
  const expectedRpIdHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(expectedRpId))
  );
  if (!equalBytes(authenticatorData.subarray(0, 32), expectedRpIdHash)) {
    throw new Error("That passkey could not be verified for this site.");
  }
  const flags = authenticatorData[32];
  if ((flags & 0x01) === 0 || (flags & 0x04) === 0) {
    throw new Error("Confirm your identity on the device to continue.");
  }

  const clientDataHash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", clientDataBytes)
  );
  const signedData = new Uint8Array(authenticatorData.length + clientDataHash.length);
  signedData.set(authenticatorData);
  signedData.set(clientDataHash, authenticatorData.length);

  const algorithm =
    security.webauthnAlgorithm === -7
      ? { name: "ECDSA", namedCurve: "P-256" }
      : security.webauthnAlgorithm === -257
        ? { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }
        : null;
  if (!algorithm) {
    throw new Error("This passkey uses an unsupported signing algorithm.");
  }
  const publicKey = await crypto.subtle.importKey(
    "spki",
    toArrayBuffer(decodeBase64Url(security.webauthnPublicKey)),
    algorithm,
    false,
    ["verify"]
  );
  const signature = decodeBase64Url(assertion.signature);
  const verificationSignature =
    security.webauthnAlgorithm === -7
      ? derEcdsaToP1363(signature)
      : signature;
  const verified = await crypto.subtle.verify(
    security.webauthnAlgorithm === -7
      ? { name: "ECDSA", hash: "SHA-256" }
      : { name: "RSASSA-PKCS1-v1_5" },
    publicKey,
    toArrayBuffer(verificationSignature),
    toArrayBuffer(signedData)
  );
  if (!verified) throw new Error("That passkey could not be verified.");

  const signCount = new DataView(
    authenticatorData.buffer,
    authenticatorData.byteOffset + 33,
    4
  ).getUint32(0, false);
  if (
    signCount > 0 &&
    security.webauthnSignCount !== undefined &&
    security.webauthnSignCount > 0 &&
    signCount <= security.webauthnSignCount
  ) {
    throw new Error("This passkey response appears to have already been used.");
  }
  await ctx.db.patch(security._id, {
    webauthnSignCount: signCount,
    webauthnChallenge: undefined,
    webauthnChallengeTarget: undefined,
    webauthnChallengeCreatedAt: undefined,
    webauthnChallengeOrigin: undefined,
    webauthnChallengeRpId: undefined,
  });
}

export async function requireLockVerification(
  ctx: MutationCtx,
  userId: string,
  target: string,
  proof: LockVerificationProof
) {
  const hasPin = proof.pinHash !== undefined;
  const hasPasskey = proof.passkeyAssertion !== undefined;
  if (hasPin === hasPasskey) {
    throw new Error("Verify with your passkey or six-digit backup code to continue.");
  }
  if (proof.pinHash !== undefined) {
    if (!(await verifyPinHashForUser(ctx, userId, proof.pinHash))) {
      throw new Error("That six-digit backup code could not be verified.");
    }
    return;
  }
  if (!proof.passkeyAssertion) {
    throw new Error("Verify with your passkey or six-digit backup code to continue.");
  }
  await verifyPasskeyAssertion(ctx, userId, target, proof.passkeyAssertion);
}

export function createPasskeyChallenge() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const binary = Array.from(bytes, (byte) => String.fromCharCode(byte)).join("");
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
