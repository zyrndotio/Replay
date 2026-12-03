import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";

const FRIEND_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const PERSONAL_STORAGE_LIMIT = 5 * 1024 * 1024 * 1024;
const MAX_STREAM_ITEMS = 60;

async function requireActiveUserId(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to manage your Friends Circle.");
  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q) => q.eq("userId", identity.subject))
    .first();
  if (profile?.isDeactivated) throw new Error("Reactivate your journal to continue.");
  return identity.subject;
}

async function createFriendCode(ctx: MutationCtx) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const bytes = crypto.getRandomValues(new Uint8Array(8));
    const code = Array.from(
      bytes,
      (byte) => FRIEND_CODE_ALPHABET[byte % FRIEND_CODE_ALPHABET.length]
    ).join("");
    const existing = await ctx.db
      .query("userProfiles")
      .withIndex("by_friend_code", (q) => q.eq("friendCode", code))
      .first();
    if (!existing) return code;
  }
  throw new Error("Could not create a Friend Code. Please try again.");
}

async function getProfile(ctx: QueryCtx | MutationCtx, userId: string) {
  return ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q) => q.eq("userId", userId))
    .first();
}

export const ensureFriendCode = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await requireActiveUserId(ctx);
    const profile = await getProfile(ctx, userId);
    if (profile?.friendCode) return profile.friendCode;
    const friendCode = await createFriendCode(ctx);
    if (profile) {
      await ctx.db.patch(profile._id, { friendCode });
    } else {
      await ctx.db.insert("userProfiles", {
        userId,
        cardStyle: "polaroid",
        accentTheme: "peach",
        fontVibe: "cozy",
        scrapbookDecorations: true,
        storageLimitBytes: PERSONAL_STORAGE_LIMIT,
        friendCode,
      });
    }
    return friendCode;
  },
});

export const getFriends = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return null;
    const ownProfile = await getProfile(ctx, identity.subject);
    if (ownProfile?.isDeactivated) return null;
    const [outgoing, incoming] = await Promise.all([
      ctx.db
        .query("friendConnections")
        .withIndex("by_requester", (q) => q.eq("requesterId", identity.subject))
        .collect(),
      ctx.db
        .query("friendConnections")
        .withIndex("by_recipient", (q) => q.eq("recipientId", identity.subject))
        .collect(),
    ]);
    const connections = [...outgoing, ...incoming];
    const friends = await Promise.all(
      connections
        .filter((connection) => connection.status === "accepted")
        .map(async (connection) => {
          const userId =
            connection.requesterId === identity.subject
              ? connection.recipientId
              : connection.requesterId;
          const profile = await ctx.db
            .query("userProfiles")
            .withIndex("by_user", (q) => q.eq("userId", userId))
            .first();
          if (profile?.isDeactivated) return null;
          return {
            connectionId: connection._id,
            userId,
            nickname: profile?.nickname || "Replay friend",
          };
        })
    ).then((items) => items.filter((item): item is NonNullable<typeof item> => item !== null));
    const [incomingRequests, outgoingRequests] = await Promise.all([
      Promise.all(
        incoming
          .filter((connection) => connection.status === "pending")
          .map(async (connection) => {
            const profile = await getProfile(ctx, connection.requesterId);
            return {
              _id: connection._id,
              requesterId: connection.requesterId,
              requesterName: profile?.isDeactivated
                ? "Paused member"
                : profile?.nickname ?? "Replay friend",
              createdAt: connection.createdAt,
            };
          })
      ),
      Promise.all(
        outgoing
          .filter((connection) => connection.status === "pending")
          .map(async (connection) => {
            const profile = await getProfile(ctx, connection.recipientId);
            return {
              _id: connection._id,
              recipientId: connection.recipientId,
              recipientName: profile?.isDeactivated
                ? "Paused member"
                : profile?.nickname ?? "Replay friend",
              createdAt: connection.createdAt,
            };
          })
      ),
    ]);
    return {
      friendCode: ownProfile?.friendCode ?? null,
      friends,
      incoming: incomingRequests,
      outgoing: outgoingRequests,
    };
  },
});

export const requestFriend = mutation({
  args: { friendCode: v.string() },
  handler: async (ctx, { friendCode }) => {
    const requesterId = await requireActiveUserId(ctx);
    const code = friendCode.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) {
      throw new Error("Enter a valid eight-character Friend Code.");
    }
    const targetProfile = await ctx.db
      .query("userProfiles")
      .withIndex("by_friend_code", (q) => q.eq("friendCode", code))
      .first();
    if (!targetProfile || targetProfile.isDeactivated) {
      throw new Error("That Friend Code could not be found.");
    }
    const recipientId = targetProfile.userId;
    if (recipientId === requesterId) throw new Error("That is your own Friend Code.");
    const [forward, reverse] = await Promise.all([
      ctx.db
        .query("friendConnections")
        .withIndex("by_pair", (q) =>
          q.eq("requesterId", requesterId).eq("recipientId", recipientId)
        )
        .first(),
      ctx.db
        .query("friendConnections")
        .withIndex("by_pair", (q) =>
          q.eq("requesterId", recipientId).eq("recipientId", requesterId)
        )
        .first(),
    ]);
    if (forward?.status === "accepted" || reverse?.status === "accepted") {
      throw new Error("You are already connected in Friends Circle.");
    }
    if (reverse) {
      await ctx.db.patch(reverse._id, {
        status: "accepted",
        updatedAt: Date.now(),
      });
      return "accepted";
    }
    if (forward) return "pending";
    const recipientConnections = await ctx.db
      .query("friendConnections")
      .withIndex("by_recipient", (q) => q.eq("recipientId", recipientId))
      .collect();
    if (
      recipientConnections.filter((connection) => connection.status === "accepted")
        .length >= 100
    ) {
      throw new Error("This Friends Circle has reached its 100-person limit.");
    }
    await ctx.db.insert("friendConnections", {
      requesterId,
      recipientId,
      status: "pending",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    });
    return "pending";
  },
});

export const respondToFriendRequest = mutation({
  args: {
    requestId: v.id("friendConnections"),
    accept: v.boolean(),
  },
  handler: async (ctx, { requestId, accept }) => {
    const userId = await requireActiveUserId(ctx);
    const request = await ctx.db.get(requestId);
    if (
      !request ||
      request.recipientId !== userId ||
      request.status !== "pending"
    ) {
      throw new Error("That Friend request is no longer available.");
    }
    if (accept) {
      await ctx.db.patch(requestId, {
        status: "accepted",
        updatedAt: Date.now(),
      });
    } else {
      await ctx.db.delete(requestId);
    }
  },
});

export const removeFriend = mutation({
  args: { connectionId: v.id("friendConnections") },
  handler: async (ctx, { connectionId }) => {
    const userId = await requireActiveUserId(ctx);
    const connection = await ctx.db.get(connectionId);
    if (
      !connection ||
      connection.status !== "accepted" ||
      (connection.requesterId !== userId && connection.recipientId !== userId)
    ) {
      throw new Error("That Friends Circle connection could not be found.");
    }
    await ctx.db.delete(connectionId);
  },
});

export const getStream = query({
  args: { spaceId: v.optional(v.id("spaces")) },
  handler: async (ctx, { spaceId }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const viewerProfile = await getProfile(ctx, identity.subject);
    if (viewerProfile?.isDeactivated) return [];
    const friendLinks = await Promise.all([
      ctx.db
        .query("friendConnections")
        .withIndex("by_requester", (q) => q.eq("requesterId", identity.subject))
        .collect(),
      ctx.db
        .query("friendConnections")
        .withIndex("by_recipient", (q) => q.eq("recipientId", identity.subject))
        .collect(),
    ]);
    const friendIds = new Set(
      friendLinks
        .flat()
        .filter((connection) => connection.status === "accepted")
        .map((connection) =>
          connection.requesterId === identity.subject
            ? connection.recipientId
            : connection.requesterId
        )
    );
    const authorIds = [identity.subject, ...friendIds];
    const personalPosts = await Promise.all(
      authorIds.map(async (userId) => {
        const memories = await ctx.db
          .query("memories")
          .withIndex("by_user_and_date", (q) => q.eq("userId", userId))
          .order("desc")
          .take(MAX_STREAM_ITEMS);
        const profile = await getProfile(ctx, userId);
        if (profile?.isDeactivated) return [];
        return memories
          .filter(
            (memory) =>
              !memory.spaceId &&
              (memory.audience ?? "private") === "friends" &&
              !memory.isLocked
          )
          .map((memory) => ({
            ...memory,
            authorName: profile?.nickname || "Replay friend",
            imageUrls: memory.storageIds.map(() => null),
          }));
      })
    );
    let spacePosts: Array<{
      memory: Doc<"memories"> & { imageUrls: (string | null)[] };
      authorName: string;
    }> = [];
    if (spaceId) {
      const membership = await ctx.db
        .query("spaceMembers")
        .withIndex("by_space_and_user", (q) =>
          q.eq("spaceId", spaceId).eq("userId", identity.subject)
        )
        .first();
      if (!membership) throw new Error("You are not a member of this space.");
      const memories = await ctx.db
        .query("memories")
        .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
        .order("desc")
        .take(MAX_STREAM_ITEMS);
      spacePosts = await Promise.all(
        memories.map(async (memory) => {
          const profile = await getProfile(ctx, memory.userId);
          if (profile?.isDeactivated) return null;
          return {
            memory: {
              ...memory,
              imageUrls: await Promise.all(
                memory.storageIds.map((storageId) =>
                  ctx.storage.getUrl(storageId)
                )
              ),
            },
            authorName: profile?.nickname || "Replay friend",
          };
        })
      ).then((items) => items.filter((item): item is NonNullable<typeof item> => item !== null));
    }
    const friendsPosts = await Promise.all(
      personalPosts.flat().map(async (memory) => {
      const { authorName, ...memoryData } = memory;
      return {
        memory: {
          ...memoryData,
          imageUrls: await Promise.all(
            memory.storageIds.map((storageId) => ctx.storage.getUrl(storageId))
          ),
        },
        authorName,
      };
      })
    );
    return [...friendsPosts, ...spacePosts]
      .sort((left, right) => right.memory.date - left.memory.date)
      .slice(0, MAX_STREAM_ITEMS);
  },
});
