import { v } from "convex/values";
import type { QueryCtx } from "./_generated/server";
import { internalQuery } from "./_generated/server";
import { getStorageUsage } from "./lib/storageQuota";

async function isActive(ctx: QueryCtx, userId: string) {
  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
  return !profile?.isDeactivated;
}

async function isFriend(
  ctx: QueryCtx,
  leftUserId: string,
  rightUserId: string
) {
  const [forward, reverse] = await Promise.all([
    ctx.db
      .query("friendConnections")
      .withIndex("by_pair", (q) =>
        q.eq("requesterId", leftUserId).eq("recipientId", rightUserId)
      )
      .first(),
    ctx.db
      .query("friendConnections")
      .withIndex("by_pair", (q) =>
        q.eq("requesterId", rightUserId).eq("recipientId", leftUserId)
      )
      .first(),
  ]);
  return forward?.status === "accepted" || reverse?.status === "accepted";
}

export const checkUploadQuota = internalQuery({
  args: {
    userId: v.string(),
    spaceId: v.optional(v.id("spaces")),
    totalBytes: v.number(),
  },
  handler: async (ctx, { userId, spaceId, totalBytes }) => {
    if (!(await isActive(ctx, userId))) {
      throw new Error("Reactivate your journal before adding memories.");
    }
    const { limitBytes, usedBytes } = await getStorageUsage(ctx, userId, spaceId);
    const availableBytes = Math.max(0, limitBytes - usedBytes);
    if (!Number.isSafeInteger(totalBytes) || totalBytes < 0 || totalBytes > availableBytes) {
      throw new Error(
        `This upload exceeds the available storage. ${Math.ceil(availableBytes / 1024 / 1024)} MB remain.`
      );
    }
    return { limitBytes, usedBytes, availableBytes };
  },
});

export const authorizeAttachment = internalQuery({
  args: {
    userId: v.string(),
    memoryId: v.id("memories"),
    r2Key: v.string(),
  },
  handler: async (ctx, { userId, memoryId, r2Key }) => {
    if (!(await isActive(ctx, userId))) throw new Error("Reactivate your journal to continue.");
    const memory = await ctx.db.get(memoryId);
    if (!memory || !memory.attachments?.some((attachment) => attachment.r2Key === r2Key)) {
      throw new Error("This attachment is no longer available.");
    }
    const authorProfile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", memory.userId))
      .first();
    if (authorProfile?.isDeactivated) throw new Error("This memory is private now.");
    if (memory.spaceId) {
      const membership = await ctx.db
        .query("spaceMembers")
        .withIndex("by_space_and_user", (q) =>
          q.eq("spaceId", memory.spaceId!).eq("userId", userId)
        )
        .first();
      if (!membership) throw new Error("You are not a member of this space.");
    } else if (
      memory.userId !== userId &&
      ((memory.audience ?? "private") !== "friends" ||
        !(await isFriend(ctx, memory.userId, userId)))
    ) {
      throw new Error("This memory is private.");
    }
    return true;
  },
});

export const authorizeSharedAttachment = internalQuery({
  args: { token: v.string(), r2Key: v.string() },
  handler: async (ctx, { token, r2Key }) => {
    const memory = await ctx.db
      .query("memories")
      .withIndex("by_share_token", (q) => q.eq("shareToken", token))
      .first();
    if (
      !memory ||
      memory.spaceId ||
      memory.isLocked ||
      !memory.attachments?.some((attachment) => attachment.r2Key === r2Key)
    ) {
      throw new Error("This memory is private now.");
    }
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", memory.userId))
      .first();
    if (profile?.isDeactivated) throw new Error("This memory is private now.");
    return true;
  },
});

export const getAccountDeletionKeys = internalQuery({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const userMemories = await ctx.db
      .query("memories")
      .withIndex("by_user_and_date", (q) => q.eq("userId", userId))
      .collect();
    const ownedSpaces = await ctx.db
      .query("spaces")
      .withIndex("by_owner", (q) => q.eq("ownerId", userId))
      .collect();
    const soloSpaceMemories = await Promise.all(
      ownedSpaces.map(async (space) => {
        const members = await ctx.db
          .query("spaceMembers")
          .withIndex("by_space_and_user", (q) => q.eq("spaceId", space._id))
          .collect();
        if (members.some((member) => member.userId !== userId)) return [];
        return ctx.db
          .query("memories")
          .withIndex("by_space_and_date", (q) => q.eq("spaceId", space._id))
          .collect();
      })
    );
    const keys = new Set<string>();
    for (const memory of [...userMemories, ...soloSpaceMemories.flat()]) {
      for (const attachment of memory.attachments ?? []) keys.add(attachment.r2Key);
    }
    return [...keys];
  },
});
