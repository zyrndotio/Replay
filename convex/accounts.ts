import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { requireLockVerification } from "./lib/lockVerification";
import type { MutationCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

async function requireIdentity(ctx: {
  auth: { getUserIdentity: () => Promise<{ subject: string } | null> };
}) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to manage your account.");
  return identity.subject;
}

export const getMyAccountStatus = query({
  args: {},
  handler: async (ctx) => {
    const userId = (await ctx.auth.getUserIdentity())?.subject;
    if (!userId) return null;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    return { isDeactivated: Boolean(profile?.isDeactivated) };
  },
});

export const deactivateMyAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireIdentity(ctx);
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (profile?.isDeactivated) return;
    if (profile) {
      await ctx.db.patch(profile._id, { isDeactivated: true });
    } else {
      await ctx.db.insert("userProfiles", {
        userId,
        cardStyle: "polaroid",
        accentTheme: "peach",
        fontVibe: "cozy",
        scrapbookDecorations: true,
        isDeactivated: true,
      });
    }
  },
});

export const reactivateMyAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireIdentity(ctx);
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (!profile?.isDeactivated) return;
    await ctx.db.patch(profile._id, { isDeactivated: false });
  },
});

const passkeyAssertionValidator = v.object({
  credentialId: v.string(),
  clientDataJSON: v.string(),
  authenticatorData: v.string(),
  signature: v.string(),
});

async function deleteMemoryData(ctx: MutationCtx, memoryId: Id<"memories">) {
  const memory = await ctx.db.get(memoryId);
  if (!memory) return;
  const [likes, comments, reactions] = await Promise.all([
    ctx.db
      .query("memoryLikes")
      .withIndex("by_memory_and_user", (q) => q.eq("memoryId", memory._id))
      .collect(),
    ctx.db
      .query("memoryComments")
      .withIndex("by_memory_and_created_at", (q) =>
        q.eq("memoryId", memory._id)
      )
      .collect(),
    ctx.db
      .query("memoryReactions")
      .withIndex("by_memory_and_user", (q) => q.eq("memoryId", memory._id))
      .collect(),
  ]);
  await Promise.all([
    ...likes.map((like) => ctx.db.delete(like._id)),
    ...comments.map((comment) => ctx.db.delete(comment._id)),
    ...reactions.map((reaction) => ctx.db.delete(reaction._id)),
    ...memory.storageIds.map(async (storageId) => {
      try {
        await ctx.storage.delete(storageId);
      } catch (error) {
        if (await ctx.storage.getMetadata(storageId)) throw error;
      }
    }),
  ]);
  await ctx.db.delete(memory._id);
}

async function deleteSpaceData(ctx: MutationCtx, spaceId: Id<"spaces">) {
  const memories = await ctx.db
    .query("memories")
    .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
    .collect();
  for (const memory of memories) {
    await deleteMemoryData(ctx, memory._id);
  }
  const members = await ctx.db
    .query("spaceMembers")
    .withIndex("by_space_and_user", (q) => q.eq("spaceId", spaceId))
    .collect();
  await Promise.all(members.map((member) => ctx.db.delete(member._id)));
  await ctx.db.delete(spaceId);
}

export const verifyAccountDeletion = internalMutation({
  args: {
    userId: v.string(),
    confirmation: v.literal("DELETE"),
    pinHash: v.optional(v.string()),
    passkeyAssertion: v.optional(passkeyAssertionValidator),
  },
  handler: async (ctx, { userId, pinHash, passkeyAssertion }) => {
    const security = await ctx.db
      .query("userSecurity")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    const hasLock = Boolean(
      security?.pinHash ||
        (security?.webauthnCredentialId &&
          security.webauthnPublicKey &&
          security.webauthnAlgorithm !== undefined)
    );
    if (hasLock) {
      await requireLockVerification(ctx, userId, "delete-account", {
        pinHash,
        passkeyAssertion,
      });
    }
  },
});

export const deleteAccountData = internalMutation({
  args: { userId: v.string() },
  handler: async (ctx, { userId }) => {
    const [memories, memberships, ownedSpaces, likes, comments, reactions, outgoing, incoming] =
      await Promise.all([
        ctx.db
          .query("memories")
          .withIndex("by_user_and_date", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("spaceMembers")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("spaces")
          .withIndex("by_owner", (q) => q.eq("ownerId", userId))
          .collect(),
        ctx.db
          .query("memoryLikes")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("memoryComments")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("memoryReactions")
          .withIndex("by_user", (q) => q.eq("userId", userId))
          .collect(),
        ctx.db
          .query("friendConnections")
          .withIndex("by_requester", (q) => q.eq("requesterId", userId))
          .collect(),
        ctx.db
          .query("friendConnections")
          .withIndex("by_recipient", (q) => q.eq("recipientId", userId))
          .collect(),
      ]);
    for (const memory of memories) await deleteMemoryData(ctx, memory._id);
      const userMemoryIds = new Set(memories.map((memory) => memory._id));
    await Promise.all([
        ...likes
          .filter((like) => !userMemoryIds.has(like.memoryId))
          .map((like) => ctx.db.delete(like._id)),
        ...comments
          .filter((comment) => !userMemoryIds.has(comment.memoryId))
          .map((comment) => ctx.db.delete(comment._id)),
        ...reactions
          .filter((reaction) => !userMemoryIds.has(reaction.memoryId))
          .map((reaction) => ctx.db.delete(reaction._id)),
      ...outgoing.map((connection) => ctx.db.delete(connection._id)),
      ...incoming.map((connection) => ctx.db.delete(connection._id)),
    ]);

    const ownedIds = new Set(ownedSpaces.map((space) => space._id));
    for (const space of ownedSpaces) {
      const spaceMembers = await ctx.db
        .query("spaceMembers")
        .withIndex("by_space_and_user", (q) => q.eq("spaceId", space._id))
        .collect();
      const otherMembers = spaceMembers.filter(
        (member) => member.userId !== userId
      );
      const ownMembership = spaceMembers.find((member) => member.userId === userId);
      if (otherMembers.length > 0) {
        const successor = otherMembers.sort((a, b) => a.joinedAt - b.joinedAt)[0];
        await ctx.db.patch(space._id, { ownerId: successor.userId });
        await ctx.db.patch(successor._id, { role: "owner" });
        if (ownMembership) await ctx.db.delete(ownMembership._id);
      } else {
        await deleteSpaceData(ctx, space._id);
      }
    }
    await Promise.all(
      memberships
        .filter((membership) => !ownedIds.has(membership.spaceId))
        .map((membership) => ctx.db.delete(membership._id))
    );
    const [profile, security] = await Promise.all([
      ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first(),
      ctx.db
        .query("userSecurity")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first(),
    ]);
    await Promise.all([
      ...(profile ? [ctx.db.delete(profile._id)] : []),
      ...(security ? [ctx.db.delete(security._id)] : []),
    ]);
  },
});
