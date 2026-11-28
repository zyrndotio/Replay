import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export default defineSchema({
  userProfiles: defineTable({
    userId: v.string(),
    nickname: v.optional(v.string()),
    bio: v.optional(v.string()),
    cardStyle: v.string(),
    accentTheme: v.string(),
    fontVibe: v.optional(v.string()),
    scrapbookDecorations: v.optional(v.boolean()),
  }).index("by_user", ["userId"]),
  spaces: defineTable({
    name: v.string(),
    ownerId: v.string(),
    inviteCode: v.string(),
    isLocked: v.optional(v.boolean()),
    createdAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_invite_code", ["inviteCode"]),
  spaceMembers: defineTable({
    spaceId: v.id("spaces"),
    userId: v.string(),
    role: v.string(),
    displayName: v.string(),
    joinedAt: v.number(),
  })
    .index("by_space_and_user", ["spaceId", "userId"])
    .index("by_user", ["userId"]),
  userSecurity: defineTable({
    userId: v.string(),
    pinHash: v.optional(v.string()),
    pinSalt: v.optional(v.string()),
    webauthnCredentialId: v.optional(v.string()),
    webauthnPublicKey: v.optional(v.string()),
    webauthnAlgorithm: v.optional(v.number()),
    webauthnSignCount: v.optional(v.number()),
    webauthnChallenge: v.optional(v.string()),
    webauthnChallengeTarget: v.optional(v.string()),
    webauthnChallengeCreatedAt: v.optional(v.number()),
    webauthnChallengeOrigin: v.optional(v.string()),
    webauthnChallengeRpId: v.optional(v.string()),
    autoLockMinutes: v.number(),
    failedPinAttempts: v.optional(v.number()),
    pinLockedUntil: v.optional(v.number()),
  }).index("by_user", ["userId"]),
  memories: defineTable({
    userId: v.string(),
    title: v.string(),
    description: v.string(),
    date: v.number(),
    category: v.string(),
    isFavorite: v.boolean(),
    storageIds: v.array(v.id("_storage")),
    spaceId: v.optional(v.id("spaces")),
    isLocked: v.optional(v.boolean()),
    shareToken: v.optional(v.string()),
  })
    .index("by_user_and_date", ["userId", "date"])
    .index("by_user_and_category", ["userId", "category"])
    .index("by_space_and_date", ["spaceId", "date"])
    .index("by_share_token", ["shareToken"])
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["userId", "category", "spaceId"],
    }),
  memoryLikes: defineTable({
    memoryId: v.id("memories"),
    userId: v.string(),
    createdAt: v.number(),
  }).index("by_memory_and_user", ["memoryId", "userId"]),
  memoryComments: defineTable({
    memoryId: v.id("memories"),
    userId: v.string(),
    authorName: v.string(),
    authorAvatar: v.optional(v.string()),
    parentCommentId: v.optional(v.id("memoryComments")),
    content: v.string(),
    createdAt: v.number(),
  }).index("by_memory_and_created_at", ["memoryId", "createdAt"]),
});
