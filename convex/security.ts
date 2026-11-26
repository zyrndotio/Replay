import { v } from "convex/values";
import { mutation, query } from "./_generated/server";

async function requireUserId(ctx: {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
}) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to manage security settings.");
  return identity.subject;
}

export const getMySecurity = query({
  args: {},
  handler: async (ctx) => {
    const userId = await requireUserId(ctx);
    const security = await ctx.db
      .query("userSecurity")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    return {
      pinSalt: security?.pinSalt ?? null,
      hasPin: Boolean(security?.pinHash),
      webauthnCredentialId: security?.webauthnCredentialId ?? null,
      autoLockMinutes: security?.autoLockMinutes ?? 5,
    };
  },
});

export const setupSecurityLock = mutation({
  args: {
    pinHash: v.string(),
    pinSalt: v.string(),
    webauthnCredentialId: v.optional(v.string()),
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
    const updates = {
      userId,
      pinHash: args.pinHash,
      pinSalt: args.pinSalt,
      webauthnCredentialId: args.webauthnCredentialId,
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
    const security = await ctx.db
      .query("userSecurity")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!security?.pinHash || security.pinLockedUntil && security.pinLockedUntil > Date.now()) {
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
      pinLockedUntil: attempts >= 5 ? Date.now() + 60_000 : undefined,
    });
    return false;
  },
});

export const toggleSpaceLock = mutation({
  args: { spaceId: v.id("spaces"), isLocked: v.boolean() },
  handler: async (ctx, { spaceId, isLocked }) => {
    const userId = await requireUserId(ctx);
    const space = await ctx.db.get(spaceId);
    if (!space || space.ownerId !== userId) {
      throw new Error("Only the space owner can change its lock.");
    }
    await ctx.db.patch(spaceId, { isLocked });
  },
});

export const toggleMemoryLock = mutation({
  args: { memoryId: v.id("memories"), isLocked: v.boolean() },
  handler: async (ctx, { memoryId, isLocked }) => {
    const userId = await requireUserId(ctx);
    const memory = await ctx.db.get(memoryId);
    if (!memory || memory.userId !== userId || memory.spaceId) {
      throw new Error("Only your personal memories can be locked.");
    }
    await ctx.db.patch(memoryId, { isLocked });
  },
});
