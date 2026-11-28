export type PasskeyAssertion = {
  credentialId: string;
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
};

export type LockVerificationProof =
  | { pinHash: string; passkeyAssertion?: never }
  | { passkeyAssertion: PasskeyAssertion; pinHash?: never };
