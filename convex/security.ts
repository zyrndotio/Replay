import { v } from "convex/values";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import {
  createPasskeyChallenge,
  requireLockVerification,
  verifyPasskeyAssertion,
  verifyPinHashForUser,
} from "./lib/lockVerification";

const passkeyAssertionValidator = v.object({
  credentialId: v.string(),
  clientDataJSON: v.string(),
  authenticatorData: v.string(),
  signature: v.string(),
});

async function requireUserId(ctx: MutationCtx | QueryCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to manage security settings.");
  return identity.subject;
}

async function requireConfiguredLockMethod(ctx: MutationCtx, userId: string) {
  const security = await ctx.db
    .query("userSecurity")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
  if (
    !security?.pinHash &&
    !(
      security?.webauthnCredentialId &&
      security.webauthnPublicKey &&
      security.webauthnAlgorithm !== undefined
    )
  ) {
    throw new Error("Set up a passkey or backup code before locking this item.");
  }
}

export const getMySecurity = query({
  args: {},
  handler: async (ctx) => {
    const userId = (await ctx.auth.getUserIdentity())?.subject;
    if (!userId) return null;
    const security = await ctx.db
      .query("userSecurity")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    return {
      pinSalt: security?.pinSalt ?? null,
      hasPin: Boolean(security?.pinHash),
      webauthnCredentialId:
        security?.webauthnPublicKey && security.webauthnAlgorithm !== undefined
          ? security.webauthnCredentialId ?? null
          : null,
      hasPasskey: Boolean(
        security?.webauthnPublicKey &&
          security.webauthnAlgorithm !== undefined &&
          security.webauthnCredentialId
      ),
      autoLockMinutes: security?.autoLockMinutes ?? 5,
    };
  },
});

export const setupSecurityLock = mutation({
  args: {
    pinHash: v.string(),
    pinSalt: v.string(),
    webauthnCredentialId: v.optional(v.string()),
    webauthnPublicKey: v.optional(v.string()),
    webauthnAlgorithm: v.optional(v.number()),
    autoLockMinutes: v.number(),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (!/^[a-f0-9]{64}$/i.test(args.pinHash)) {
      throw new Error("The backup code could not be saved.");
    }
    if (!/^[a-f0-9]{32,}$/i.test(args.pinSalt)) {
      throw new Error("The backup code could not be saved.");
    }
    if (![0, 1, 5, 15].includes(args.autoLockMinutes)) {
      throw new Error("Choose a valid auto-lock interval.");
    }
    const existing = await ctx.db
      .query("userSecurity")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    const hasPasskeyData =
      args.webauthnPublicKey !== undefined ||
      args.webauthnAlgorithm !== undefined;
    if (hasPasskeyData) {
      if (
        args.webauthnCredentialId === undefined ||
        args.webauthnPublicKey === undefined ||
        args.webauthnAlgorithm === undefined ||
        !/^[A-Za-z0-9_-]+$/.test(args.webauthnCredentialId) ||
        !/^[A-Za-z0-9_-]+$/.test(args.webauthnPublicKey) ||
        ![-7, -257].includes(args.webauthnAlgorithm)
      ) {
        throw new Error("The device passkey could not be saved.");
      }
    }
    const hasNewPasskey = hasPasskeyData;
    const keepExistingPasskey =
      !hasNewPasskey &&
      args.webauthnCredentialId === existing?.webauthnCredentialId &&
      Boolean(existing?.webauthnPublicKey) &&
      existing?.webauthnAlgorithm !== undefined;
    const updates = {
      userId,
      pinHash: args.pinHash,
      pinSalt: args.pinSalt,
      webauthnCredentialId: hasNewPasskey || keepExistingPasskey
        ? args.webauthnCredentialId
        : undefined,
      webauthnPublicKey: hasNewPasskey
        ? args.webauthnPublicKey
        : keepExistingPasskey
          ? existing?.webauthnPublicKey
          : undefined,
      webauthnAlgorithm: hasNewPasskey
        ? args.webauthnAlgorithm
        : keepExistingPasskey
          ? existing?.webauthnAlgorithm
          : undefined,
      webauthnSignCount: hasNewPasskey
        ? 0
        : keepExistingPasskey
          ? existing?.webauthnSignCount
          : undefined,
      webauthnChallenge: undefined,
      webauthnChallengeTarget: undefined,
      webauthnChallengeCreatedAt: undefined,
      webauthnChallengeOrigin: undefined,
      webauthnChallengeRpId: undefined,
      autoLockMinutes: args.autoLockMinutes,
      failedPinAttempts: 0,
      pinLockedUntil: undefined,
    };
    if (existing) await ctx.db.patch(existing._id, updates);
    else await ctx.db.insert("userSecurity", updates);
  },
});

export const verifyPinHash = mutation({
  args: { pinHash: v.string() },
  handler: async (ctx, { pinHash }) => {
    const userId = await requireUserId(ctx);
    return verifyPinHashForUser(ctx, userId, pinHash);
  },
});

export const beginPasskeyVerification = mutation({
  args: {
    target: v.string(),
    origin: v.string(),
    rpId: v.string(),
  },
  handler: async (ctx, { target, origin, rpId }) => {
    const userId = await requireUserId(ctx);
    const security = await ctx.db
      .query("userSecurity")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (
      !security?.webauthnCredentialId ||
      !security.webauthnPublicKey ||
      security.webauthnAlgorithm === undefined
    ) {
      throw new Error("Set up a device passkey in Account Settings first.");
    }
    let parsedOrigin: URL;
    try {
      parsedOrigin = new URL(origin);
    } catch {
      throw new Error("Passkey verification is unavailable for this site.");
    }
    if (
      parsedOrigin.origin !== origin ||
      parsedOrigin.hostname !== rpId ||
      !["https:", "http:"].includes(parsedOrigin.protocol) ||
      (parsedOrigin.protocol === "http:" && rpId !== "localhost")
    ) {
      throw new Error("Passkey verification is unavailable for this site.");
    }
    const challenge = createPasskeyChallenge();
    await ctx.db.patch(security._id, {
      webauthnChallenge: challenge,
      webauthnChallengeTarget: target,
      webauthnChallengeCreatedAt: Date.now(),
      webauthnChallengeOrigin: origin,
      webauthnChallengeRpId: rpId,
    });
    return { challenge, credentialId: security.webauthnCredentialId };
  },
});

export const completePasskeyVerification = mutation({
  args: {
    target: v.string(),
    passkeyAssertion: passkeyAssertionValidator,
  },
  handler: async (ctx, { target, passkeyAssertion }) => {
    const userId = await requireUserId(ctx);
    await verifyPasskeyAssertion(ctx, userId, target, passkeyAssertion);
  },
});

export const toggleSpaceLock = mutation({
  args: {
    spaceId: v.id("spaces"),
    isLocked: v.boolean(),
    pinHash: v.optional(v.string()),
    passkeyVerified: v.optional(v.boolean()),
    passkeyAssertion: v.optional(passkeyAssertionValidator),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const space = await ctx.db.get(args.spaceId);
    if (!space || space.ownerId !== userId) {
      throw new Error("Only the space owner can change its lock.");
    }
    if (space.isLocked && !args.isLocked) {
      if (args.passkeyVerified === true && !args.passkeyAssertion) {
        throw new Error("Complete device passkey verification before unlocking this space.");
      }
      if (args.passkeyVerified === false && args.passkeyAssertion) {
        throw new Error("The passkey verification could not be confirmed.");
      }
      await requireLockVerification(
        ctx,
        userId,
        `space:${args.spaceId}`,
        args
      );
    }
    if (args.isLocked && !space.isLocked) {
      await requireConfiguredLockMethod(ctx, userId);
    }
    await ctx.db.patch(args.spaceId, { isLocked: args.isLocked });
  },
});

export const toggleMemoryLock = mutation({
  args: {
    memoryId: v.id("memories"),
    isLocked: v.boolean(),
    pinHash: v.optional(v.string()),
    passkeyVerified: v.optional(v.boolean()),
    passkeyAssertion: v.optional(passkeyAssertionValidator),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    const memory = await ctx.db.get(args.memoryId);
    if (!memory || memory.userId !== userId || memory.spaceId) {
      throw new Error("Only your personal memories can be locked.");
    }
    if (memory.isLocked && !args.isLocked) {
      if (args.passkeyVerified === true && !args.passkeyAssertion) {
        throw new Error("Complete device passkey verification before unlocking this memory.");
      }
      if (args.passkeyVerified === false && args.passkeyAssertion) {
        throw new Error("The passkey verification could not be confirmed.");
      }
      await requireLockVerification(
        ctx,
        userId,
        `memory:${args.memoryId}`,
        args
      );
    }
    if (args.isLocked && !memory.isLocked) {
      await requireConfiguredLockMethod(ctx, userId);
    }
    await ctx.db.patch(args.memoryId, { isLocked: args.isLocked });
  },
});
