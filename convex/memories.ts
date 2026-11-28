import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import { assertTextSafety } from "./moderation";

async function requireUserId(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to access memories.");
  return identity.subject;
}

async function getOptionalUserId(ctx: QueryCtx) {
  return (await ctx.auth.getUserIdentity())?.subject ?? null;
}

async function deleteStorageIfPresent(ctx: MutationCtx, storageId: Id<"_storage">) {
  try {
    await ctx.storage.delete(storageId);
  } catch (error) {
    if (await ctx.storage.getMetadata(storageId)) throw error;
  }
}

async function requireSpaceMember(
  ctx: QueryCtx | MutationCtx,
  userId: string,
  spaceId: Id<"spaces">
) {
  const membership = await ctx.db
    .query("spaceMembers")
    .withIndex("by_space_and_user", (q) =>
      q.eq("spaceId", spaceId).eq("userId", userId)
    )
    .first();
  if (!membership) throw new Error("You are not a member of this space.");
}

async function requireMemoryAccess(
  ctx: MutationCtx,
  memory: Doc<"memories">,
  userId: string,
  canManage = false
) {
  if (!memory.spaceId) {
    if (memory.userId !== userId) throw new Error("Memory not found.");
    return;
  }
  await requireSpaceMember(ctx, userId, memory.spaceId);
  if (canManage && memory.userId !== userId) {
    const space = await ctx.db.get(memory.spaceId);
    if (space?.ownerId !== userId) {
      throw new Error("Only the memory author or space owner can change it.");
    }
  }
}

async function withImageUrls(ctx: QueryCtx, memory: Doc<"memories">) {
  return {
    ...memory,
    imageUrls: await Promise.all(
      memory.storageIds.map((storageId) => ctx.storage.getUrl(storageId))
    ),
  };
}

async function getScopedMemories(
  ctx: QueryCtx,
  userId: string,
  spaceId?: Id<"spaces">,
  category?: string,
  search?: string
) {
  if (spaceId) {
    await requireSpaceMember(ctx, userId, spaceId);
    if (search) {
      return ctx.db
        .query("memories")
        .withSearchIndex("search_title", (q) => {
          let searchQuery = q.search("title", search).eq("spaceId", spaceId);
          if (category) searchQuery = searchQuery.eq("category", category);
          return searchQuery;
        })
        .collect();
    }
    let query = ctx.db
      .query("memories")
      .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
      .order("desc");
    if (category) {
      query = ctx.db
        .query("memories")
        .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
        .filter((q) => q.eq(q.field("category"), category))
        .order("desc");
    }
    return query.collect();
  }

  if (search) {
    const results = await ctx.db
      .query("memories")
      .withSearchIndex("search_title", (q) => {
        let searchQuery = q.search("title", search).eq("userId", userId);
        if (category) searchQuery = searchQuery.eq("category", category);
        return searchQuery;
      })
      .collect();
    return results.filter((memory) => !memory.spaceId);
  }
  const results = await ctx.db
    .query("memories")
    .withIndex("by_user_and_date", (q) => q.eq("userId", userId))
    .order("desc")
    .collect();
  return results.filter((memory) => !memory.spaceId && (!category || memory.category === category));
}

export const generateUploadUrl = mutation({
  args: {},
  handler: async (ctx) => {
    await requireUserId(ctx);
    return ctx.storage.generateUploadUrl();
  },
});

export const createMemory = mutation({
  args: {
    title: v.string(),
    description: v.string(),
    date: v.number(),
    category: v.string(),
    storageIds: v.array(v.id("_storage")),
    spaceId: v.optional(v.id("spaces")),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (args.spaceId) await requireSpaceMember(ctx, userId, args.spaceId);
    const title = args.title.trim();
    const description = args.description.trim();
    const category = args.category.trim();
    if (!title || title.length > 120) {
      throw new Error("Memory titles must be between 1 and 120 characters.");
    }
    if (!category || category.length > 60) {
      throw new Error("Categories must be between 1 and 60 characters.");
    }
    if (description.length > 5000) {
      throw new Error("Memory stories must be 5,000 characters or fewer.");
    }
    assertTextSafety(`${title}\n${description}\n${category}`);
    return ctx.db.insert("memories", {
      ...args,
      title,
      description,
      category,
      userId,
      isFavorite: false,
    });
  },
});

export const updateMemory = mutation({
  args: {
    id: v.id("memories"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    date: v.optional(v.number()),
    category: v.optional(v.string()),
    storageIds: v.optional(v.array(v.id("_storage"))),
  },
  handler: async (ctx, { id, ...updates }) => {
    const userId = await requireUserId(ctx);
    const memory = await ctx.db.get(id);
    if (!memory) throw new Error("Memory not found.");
    await requireMemoryAccess(ctx, memory, userId, true);
    const title = updates.title?.trim();
    const description = updates.description?.trim();
    const category = updates.category?.trim();
    if (title !== undefined && (!title || title.length > 120)) {
      throw new Error("Memory titles must be between 1 and 120 characters.");
    }
    if (category !== undefined && (!category || category.length > 60)) {
      throw new Error("Categories must be between 1 and 60 characters.");
    }
    if (description !== undefined && description.length > 5000) {
      throw new Error("Memory stories must be 5,000 characters or fewer.");
    }
    assertTextSafety(
      [title, description, category].filter((value) => value !== undefined).join("\n")
    );

    if (updates.storageIds) {
      const retainedStorageIds = new Set(updates.storageIds);
      await Promise.all(
        memory.storageIds
          .filter((storageId) => !retainedStorageIds.has(storageId))
          .map((storageId) => deleteStorageIfPresent(ctx, storageId))
      );
    }
    await ctx.db.patch(id, {
      ...updates,
      ...(title !== undefined ? { title } : {}),
      ...(description !== undefined ? { description } : {}),
      ...(category !== undefined ? { category } : {}),
    });
  },
});

export const deleteMemory = mutation({
  args: { id: v.id("memories") },
  handler: async (ctx, { id }) => {
    const userId = await requireUserId(ctx);
    const memory = await ctx.db.get(id);
    if (!memory) throw new Error("Memory not found.");
    await requireMemoryAccess(ctx, memory, userId, true);
    await Promise.all(
      memory.storageIds.map((storageId) => deleteStorageIfPresent(ctx, storageId))
    );
    const [likes, comments] = await Promise.all([
      ctx.db
        .query("memoryLikes")
        .withIndex("by_memory_and_user", (q) => q.eq("memoryId", id))
        .collect(),
      ctx.db
        .query("memoryComments")
        .withIndex("by_memory_and_created_at", (q) => q.eq("memoryId", id))
        .collect(),
    ]);
    await Promise.all([
      ...likes.map((like) => ctx.db.delete(like._id)),
      ...comments.map((comment) => ctx.db.delete(comment._id)),
    ]);
    await ctx.db.delete(id);
  },
});

export const toggleFavorite = mutation({
  args: { id: v.id("memories") },
  handler: async (ctx, { id }) => {
    const userId = await requireUserId(ctx);
    const memory = await ctx.db.get(id);
    if (!memory) throw new Error("Memory not found.");
    await requireMemoryAccess(ctx, memory, userId);
    await ctx.db.patch(id, { isFavorite: !memory.isFavorite });
  },
});

export const setPublicSharing = mutation({
  args: { id: v.id("memories"), enabled: v.boolean() },
  handler: async (ctx, { id, enabled }) => {
    const userId = await requireUserId(ctx);
    const memory = await ctx.db.get(id);
    if (!memory || memory.userId !== userId) {
      throw new Error("Memory not found.");
    }
    if (memory.spaceId) {
      throw new Error("Shared-space memories cannot be published publicly.");
    }
    if (memory.isLocked && enabled) {
      throw new Error("Unlock this memory before sharing it.");
    }
    if (!enabled) {
      await ctx.db.patch(id, { shareToken: undefined });
      return null;
    }
    if (memory.shareToken) return memory.shareToken;
    for (let attempt = 0; attempt < 10; attempt += 1) {
      const token = Array.from(crypto.getRandomValues(new Uint8Array(24)), (byte) =>
        byte.toString(16).padStart(2, "0")
      ).join("");
      const existing = await ctx.db
        .query("memories")
        .withIndex("by_share_token", (q) => q.eq("shareToken", token))
        .first();
      if (!existing) {
        await ctx.db.patch(id, { shareToken: token });
        return token;
      }
    }
    throw new Error("Could not create a share link. Please try again.");
  },
});

export const getSharedMemory = query({
  args: { token: v.string() },
  handler: async (ctx, { token }) => {
    const memory = await ctx.db
      .query("memories")
      .withIndex("by_share_token", (q) => q.eq("shareToken", token))
      .first();
    if (!memory || memory.spaceId || memory.isLocked) return null;
    return {
      title: memory.title,
      description: memory.description,
      date: memory.date,
      category: memory.category,
      imageUrls: await Promise.all(
        memory.storageIds.map((storageId) => ctx.storage.getUrl(storageId))
      ),
    };
  },
});

export const getMemories = query({
  args: {
    category: v.optional(v.string()),
    search: v.optional(v.string()),
    onlyFavorites: v.optional(v.boolean()),
    spaceId: v.optional(v.id("spaces")),
  },
  handler: async (ctx, { category, search, onlyFavorites, spaceId }) => {
    const userId = await getOptionalUserId(ctx);
    if (!userId) return [];
    let memories = await getScopedMemories(
      ctx,
      userId,
      spaceId,
      category,
      search?.trim() || undefined
    );
    memories.sort((a, b) => b.date - a.date);
    if (onlyFavorites) memories = memories.filter((memory) => memory.isFavorite);
    return Promise.all(memories.map((memory) => withImageUrls(ctx, memory)));
  },
});

export const getUserCategories = query({
  args: { spaceId: v.optional(v.id("spaces")) },
  handler: async (ctx, { spaceId }) => {
    const userId = await getOptionalUserId(ctx);
    if (!userId) return [];
    const memories = await getScopedMemories(ctx, userId, spaceId);
    return [...new Set(memories.map((memory) => memory.category))]
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  },
});

export const getDashboardStats = query({
  args: { spaceId: v.optional(v.id("spaces")) },
  handler: async (ctx, { spaceId }) => {
    const userId = await getOptionalUserId(ctx);
    if (!userId) return null;
    const memories = await getScopedMemories(ctx, userId, spaceId);
    memories.sort((a, b) => b.date - a.date);

    const categoryCounts = new Map<string, number>();
    let photosCount = 0;
    let favoriteCount = 0;
    for (const memory of memories) {
      photosCount += memory.storageIds.length;
      if (memory.isFavorite) favoriteCount += 1;
      categoryCounts.set(
        memory.category,
        (categoryCounts.get(memory.category) ?? 0) + 1
      );
    }
    const categories = [...categoryCounts.entries()]
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
    const recentMemories = await Promise.all(
      memories.slice(0, 4).map((memory) => withImageUrls(ctx, memory))
    );
    return {
      totalMemories: memories.length,
      totalPhotos: photosCount,
      favoriteCount,
      categories,
      topCategory: categories[0]?.category ?? null,
      recentMemories,
    };
  },
});
