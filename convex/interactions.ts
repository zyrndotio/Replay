import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { assertTextSafety } from "./moderation";

type InteractionCtx = QueryCtx | MutationCtx;

async function requireIdentity(ctx: InteractionCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to interact with memories.");
  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q) => q.eq("userId", identity.subject))
    .first();
  if (profile?.isDeactivated) throw new Error("Reactivate your journal to continue.");
  return identity;
}

async function areFriends(
  ctx: InteractionCtx,
  userId: string,
  friendId: string
) {
  const [forward, reverse] = await Promise.all([
    ctx.db
      .query("friendConnections")
      .withIndex("by_pair", (q) =>
        q.eq("requesterId", userId).eq("recipientId", friendId)
      )
      .first(),
    ctx.db
      .query("friendConnections")
      .withIndex("by_pair", (q) =>
        q.eq("requesterId", friendId).eq("recipientId", userId)
      )
      .first(),
  ]);
  return forward?.status === "accepted" || reverse?.status === "accepted";
}

async function requireMemoryAccess(
  ctx: InteractionCtx,
  memoryId: Id<"memories">,
  userId: string
): Promise<Doc<"memories">> {
  const memory = await ctx.db.get(memoryId);
  if (!memory) throw new Error("Memory not found.");
  const authorProfile = await ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q) => q.eq("userId", memory.userId))
    .first();
  if (authorProfile?.isDeactivated) throw new Error("This memory is private now.");
  if (!memory.spaceId) {
    if (
      memory.userId !== userId &&
      ((memory.audience ?? "private") !== "friends" ||
        !(await areFriends(ctx, memory.userId, userId)))
    ) {
      throw new Error("Memory not found.");
    }
    return memory;
  }
  const membership = await ctx.db
    .query("spaceMembers")
    .withIndex("by_space_and_user", (q) =>
      q.eq("spaceId", memory.spaceId!).eq("userId", userId)
    )
    .first();
  if (!membership) throw new Error("You are not a member of this space.");
  return memory;
}

export const getSummary = query({
  args: { memoryId: v.id("memories") },
  handler: async (ctx, { memoryId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();
    if (profile?.isDeactivated) return null;
    await requireMemoryAccess(ctx, memoryId, identity.subject);
    const [likes, comments, myLike, reactions] = await Promise.all([
      ctx.db
        .query("memoryLikes")
        .withIndex("by_memory_and_user", (q) => q.eq("memoryId", memoryId))
        .collect(),
      ctx.db
        .query("memoryComments")
        .withIndex("by_memory_and_created_at", (q) => q.eq("memoryId", memoryId))
        .collect(),
      ctx.db
        .query("memoryLikes")
        .withIndex("by_memory_and_user", (q) =>
          q.eq("memoryId", memoryId).eq("userId", identity.subject)
        )
        .first(),
      ctx.db
        .query("memoryReactions")
        .withIndex("by_memory_and_user", (q) => q.eq("memoryId", memoryId))
        .collect(),
    ]);
    const reactionCounts = new Map<string, number>();
    let myReaction: string | null = null;
    for (const reaction of reactions) {
      reactionCounts.set(
        reaction.emoji,
        (reactionCounts.get(reaction.emoji) ?? 0) + 1
      );
      if (reaction.userId === identity.subject) myReaction = reaction.emoji;
    }
    return {
      likeCount: likes.length,
      commentCount: comments.length,
      isLiked: Boolean(myLike),
      reactions: [...reactionCounts.entries()].map(([emoji, count]) => ({
        emoji,
        count,
      })),
      myReaction,
    };
  },
});

export const getComments = query({
  args: { memoryId: v.id("memories") },
  handler: async (ctx, { memoryId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();
    if (profile?.isDeactivated) return [];
    await requireMemoryAccess(ctx, memoryId, identity.subject);
    const comments = await ctx.db
      .query("memoryComments")
      .withIndex("by_memory_and_created_at", (q) => q.eq("memoryId", memoryId))
      .order("asc")
      .collect();
    const roots = comments.filter((comment) => !comment.parentCommentId);
    const repliesByParent = new Map<string, typeof comments>();
    for (const comment of comments) {
      if (!comment.parentCommentId) continue;
      const key = comment.parentCommentId.toString();
      repliesByParent.set(key, [...(repliesByParent.get(key) ?? []), comment]);
    }
    return roots.map((comment) => ({
      ...comment,
      replies: repliesByParent.get(comment._id.toString()) ?? [],
    }));
  },
});

export const toggleLike = mutation({
  args: { memoryId: v.id("memories") },
  handler: async (ctx, { memoryId }) => {
    const identity = await requireIdentity(ctx);
    await requireMemoryAccess(ctx, memoryId, identity.subject);
    const existing = await ctx.db
      .query("memoryLikes")
      .withIndex("by_memory_and_user", (q) =>
        q.eq("memoryId", memoryId).eq("userId", identity.subject)
      )
      .first();
    if (existing) {
      await ctx.db.delete(existing._id);
      return false;
    }
    await ctx.db.insert("memoryLikes", {
      memoryId,
      userId: identity.subject,
      createdAt: Date.now(),
    });
    return true;
  },
});

export const toggleReaction = mutation({
  args: {
    memoryId: v.id("memories"),
    emoji: v.union(
      v.literal("❤️"),
      v.literal("🥹"),
      v.literal("😂"),
      v.literal("✨"),
      v.literal("🥳")
    ),
  },
  handler: async (ctx, { memoryId, emoji }) => {
    const identity = await requireIdentity(ctx);
    await requireMemoryAccess(ctx, memoryId, identity.subject);
    const existing = await ctx.db
      .query("memoryReactions")
      .withIndex("by_memory_and_user", (q) =>
        q.eq("memoryId", memoryId).eq("userId", identity.subject)
      )
      .first();
    if (existing?.emoji === emoji) {
      await ctx.db.delete(existing._id);
      return null;
    }
    if (existing) {
      await ctx.db.patch(existing._id, { emoji, createdAt: Date.now() });
    } else {
      await ctx.db.insert("memoryReactions", {
        memoryId,
        userId: identity.subject,
        emoji,
        createdAt: Date.now(),
      });
    }
    return emoji;
  },
});

export const addComment = mutation({
  args: {
    memoryId: v.id("memories"),
    content: v.string(),
    parentCommentId: v.optional(v.id("memoryComments")),
  },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    await requireMemoryAccess(ctx, args.memoryId, identity.subject);
    const content = args.content.trim();
    if (!content || content.length > 1000) {
      throw new Error("Comments must be between 1 and 1,000 characters.");
    }
    assertTextSafety(content);
    if (args.parentCommentId) {
      const parent = await ctx.db.get(args.parentCommentId);
      if (
        !parent ||
        parent.memoryId !== args.memoryId ||
        parent.parentCommentId
      ) {
        throw new Error("Replies can only be added to a top-level comment.");
      }
    }
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();
    return ctx.db.insert("memoryComments", {
      memoryId: args.memoryId,
      userId: identity.subject,
      authorName:
        profile?.nickname || identity.name || identity.email || "Replay member",
      authorAvatar: identity.pictureUrl,
      parentCommentId: args.parentCommentId,
      content,
      createdAt: Date.now(),
    });
  },
});
