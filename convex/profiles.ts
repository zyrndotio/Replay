import { v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { assertTextSafety } from "./moderation";

const PERSONAL_STORAGE_LIMIT = 5 * 1024 * 1024 * 1024;

async function requireUserId(ctx: { auth: { getUserIdentity: () => Promise<{ subject: string } | null> } }) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to access your profile.");
  return identity.subject;
}

export const getMyProfile = query({
  args: {},
  handler: async (ctx) => {
    const userId = (await ctx.auth.getUserIdentity())?.subject;
    if (!userId) return null;
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    return profile ?? {
      userId,
      nickname: undefined,
      bio: undefined,
      cardStyle: "polaroid",
      accentTheme: "peach",
      fontVibe: "cozy",
      scrapbookDecorations: true,
      friendCode: undefined,
      isDeactivated: false,
      storageLimitBytes: PERSONAL_STORAGE_LIMIT,
    };
  },
});

export const saveMyProfile = mutation({
  args: {
    nickname: v.optional(v.string()),
    bio: v.optional(v.string()),
    cardStyle: v.string(),
    accentTheme: v.string(),
    fontVibe: v.optional(v.string()),
    scrapbookDecorations: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    const userId = await requireUserId(ctx);
    if (!["polaroid", "modern"].includes(args.cardStyle)) {
      throw new Error("Choose a supported memory card style.");
    }
    if (!["peach", "sage", "honey", "lavender"].includes(args.accentTheme)) {
      throw new Error("Choose a supported accent color.");
    }
    const fontVibe = args.fontVibe ?? "cozy";
    if (!["cozy", "storybook", "modern"].includes(fontVibe)) {
      throw new Error("Choose a supported font vibe.");
    }
    const nickname = args.nickname?.trim();
    const bio = args.bio?.trim();
    if (nickname && nickname.length > 60) {
      throw new Error("Nicknames must be 60 characters or fewer.");
    }
    if (bio && bio.length > 300) {
      throw new Error("Your bio must be 300 characters or fewer.");
    }
    assertTextSafety(`${nickname ?? ""}\n${bio ?? ""}`);
    const updates = {
      userId,
      nickname: nickname || undefined,
      bio: bio || undefined,
      cardStyle: args.cardStyle,
      accentTheme: args.accentTheme,
      fontVibe,
      scrapbookDecorations: args.scrapbookDecorations ?? true,
    };
    const existing = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", userId))
      .first();
    if (existing) {
      await ctx.db.patch(existing._id, updates);
      return existing._id;
    }
    return ctx.db.insert("userProfiles", updates);
  },
});
