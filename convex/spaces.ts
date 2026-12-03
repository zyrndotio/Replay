import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import {
  internalMutation,
  internalQuery,
  mutation,
  query,
} from "./_generated/server";
import { requireLockVerification } from "./lib/lockVerification";

const MAX_MEMBERS = 5;
const SPACE_STORAGE_LIMIT = 10 * 1024 * 1024 * 1024;
const INVITE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

async function requireIdentity(ctx: QueryCtx | MutationCtx) {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) throw new Error("You must be signed in to access spaces.");
  const profile = await ctx.db
    .query("userProfiles")
    .withIndex("by_user", (q) => q.eq("userId", identity.subject))
    .first();
  if (profile?.isDeactivated) throw new Error("Reactivate your journal to continue.");
  return identity;
}

async function requireMember(
  ctx: QueryCtx | MutationCtx,
  spaceId: Id<"spaces">,
  userId: string
) {
  const membership = await ctx.db
    .query("spaceMembers")
    .withIndex("by_space_and_user", (q) =>
      q.eq("spaceId", spaceId).eq("userId", userId)
    )
    .first();
  if (!membership) throw new Error("You are not a member of this space.");
  return membership;
}

async function createInviteCode(ctx: MutationCtx) {
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const bytes = crypto.getRandomValues(new Uint8Array(6));
    const code = Array.from(bytes, (byte) =>
      INVITE_ALPHABET[byte % INVITE_ALPHABET.length]
    ).join("");
    const existing = await ctx.db
      .query("spaces")
      .withIndex("by_invite_code", (q) => q.eq("inviteCode", code))
      .first();
    if (!existing) return code;
  }
  throw new Error("Could not create an invite code. Please try again.");
}

async function deleteSpaceData(ctx: MutationCtx, spaceId: Id<"spaces">) {
  const memories = await ctx.db
    .query("memories")
    .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
    .collect();
  for (const memory of memories) {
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
    ]);
    for (const storageId of memory.storageIds) {
      try {
        await ctx.storage.delete(storageId);
      } catch (error) {
        if (await ctx.storage.getMetadata(storageId)) throw error;
      }
    }
    await ctx.db.delete(memory._id);
  }
  const members = await ctx.db
    .query("spaceMembers")
    .withIndex("by_space_and_user", (q) => q.eq("spaceId", spaceId))
    .collect();
  await Promise.all(members.map((member) => ctx.db.delete(member._id)));
  await ctx.db.delete(spaceId);
}

export const createSpace = mutation({
  args: { name: v.string(), displayName: v.optional(v.string()) },
  handler: async (ctx, { name, displayName }) => {
    const identity = await requireIdentity(ctx);
    const cleanName = name.trim();
    if (!cleanName || cleanName.length > 50) {
      throw new Error("Space names must be between 1 and 50 characters.");
    }
    const inviteCode = await createInviteCode(ctx);
    const spaceId = await ctx.db.insert("spaces", {
      name: cleanName,
      ownerId: identity.subject,
      inviteCode,
      isLocked: false,
      createdAt: Date.now(),
      storageLimitBytes: SPACE_STORAGE_LIMIT,
    });
    await ctx.db.insert("spaceMembers", {
      spaceId,
      userId: identity.subject,
      role: "owner",
      displayName:
        displayName?.trim() || identity.name || identity.email || "Space owner",
      joinedAt: Date.now(),
    });
    return { spaceId, inviteCode };
  },
});

export const getUserSpaces = query({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return [];
    const profile = await ctx.db
      .query("userProfiles")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .first();
    if (profile?.isDeactivated) return [];
    const memberships = await ctx.db
      .query("spaceMembers")
      .withIndex("by_user", (q) => q.eq("userId", identity.subject))
      .collect();
    const spaces = await Promise.all(
      memberships.map(async (membership) => {
        const space = await ctx.db.get(membership.spaceId);
        if (!space) return null;
        const members = await ctx.db
          .query("spaceMembers")
          .withIndex("by_space_and_user", (q) =>
            q.eq("spaceId", membership.spaceId)
          )
          .collect();
        return {
          ...space,
          role: membership.role,
          memberCount: members.length,
          members: await Promise.all(
            members.map(async ({ userId, displayName, role }) => {
              const profile = await ctx.db
                .query("userProfiles")
                .withIndex("by_user", (q) => q.eq("userId", userId))
                .first();
              return {
                userId,
                displayName: profile?.isDeactivated ? "Paused member" : displayName,
                role,
              };
            })
          ),
        };
      })
    );
    return spaces.filter((space): space is NonNullable<typeof space> => space !== null);
  },
});

export const joinSpace = mutation({
  args: { inviteCode: v.string(), displayName: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const identity = await requireIdentity(ctx);
    const code = args.inviteCode.trim().toUpperCase();
    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      throw new Error("Enter a valid 6-character invite code.");
    }
    const space = await ctx.db
      .query("spaces")
      .withIndex("by_invite_code", (q) => q.eq("inviteCode", code))
      .first();
    if (!space) throw new Error("That invite code could not be found.");
    const existing = await ctx.db
      .query("spaceMembers")
      .withIndex("by_space_and_user", (q) =>
        q.eq("spaceId", space._id).eq("userId", identity.subject)
      )
      .first();
    if (existing) return space._id;
    const members = await ctx.db
      .query("spaceMembers")
      .withIndex("by_space_and_user", (q) => q.eq("spaceId", space._id))
      .collect();
    if (members.length >= MAX_MEMBERS) {
      throw new Error("This space has reached its maximum limit of 5 members.");
    }
    await ctx.db.insert("spaceMembers", {
      spaceId: space._id,
      userId: identity.subject,
      role: "member",
      displayName:
        args.displayName?.trim() || identity.name || identity.email || "Member",
      joinedAt: Date.now(),
    });
    return space._id;
  },
});

export const getSpaceR2Keys = internalQuery({
  args: { spaceId: v.id("spaces"), userId: v.string() },
  handler: async (ctx, { spaceId, userId }) => {
    const space = await ctx.db.get(spaceId);
    if (!space || space.ownerId !== userId) {
      throw new Error("Only the space owner can delete this space.");
    }
    const memories = await ctx.db
      .query("memories")
      .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
      .collect();
    return [...new Set(memories.flatMap((memory) =>
      (memory.attachments ?? []).map((attachment) => attachment.r2Key)
    ))];
  },
});

export const getLeaveSpaceR2Keys = internalQuery({
  args: { spaceId: v.id("spaces"), userId: v.string() },
  handler: async (ctx, { spaceId, userId }) => {
    const membership = await requireMember(ctx, spaceId, userId);
    if (membership.role !== "owner") return [];
    const members = await ctx.db
      .query("spaceMembers")
      .withIndex("by_space_and_user", (q) => q.eq("spaceId", spaceId))
      .collect();
    if (members.some((member) => member.userId !== userId)) return [];
    const memories = await ctx.db
      .query("memories")
      .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
      .collect();
    return [...new Set(memories.flatMap((memory) =>
      (memory.attachments ?? []).map((attachment) => attachment.r2Key)
    ))];
  },
});

export const verifySpaceRemoval = internalMutation({
  args: {
    spaceId: v.id("spaces"),
    userId: v.string(),
    kind: v.union(v.literal("delete"), v.literal("leave")),
    pinHash: v.optional(v.string()),
    passkeyAssertion: v.optional(
      v.object({
        credentialId: v.string(),
        clientDataJSON: v.string(),
        authenticatorData: v.string(),
        signature: v.string(),
      })
    ),
  },
  handler: async (ctx, args) => {
    const { userId, spaceId } = args;
    const space = await ctx.db.get(args.spaceId);
    if (!space) throw new Error("Space not found.");
    if (args.kind === "delete" && space.ownerId !== userId) {
      throw new Error("Only the space owner can delete this space.");
    }
    let removesLastSpaceMember = false;
    if (args.kind === "leave") {
      const membership = await requireMember(ctx, spaceId, userId);
      if (membership.role === "owner") {
        const members = await ctx.db
          .query("spaceMembers")
          .withIndex("by_space_and_user", (q) => q.eq("spaceId", spaceId))
          .collect();
        removesLastSpaceMember = !members.some((member) => member.userId !== userId);
      }
    }
    if (space.isLocked && (args.kind === "delete" || removesLastSpaceMember)) {
      await requireLockVerification(
        ctx,
        userId,
        `delete-space:${spaceId}`,
        args
      );
    }
  },
});

export const deleteSpace = internalMutation({
  args: { spaceId: v.id("spaces"), userId: v.string() },
  handler: async (ctx, { spaceId, userId }) => {
    const space = await ctx.db.get(spaceId);
    if (!space || space.ownerId !== userId) {
      throw new Error("Only the space owner can delete this space.");
    }
    await deleteSpaceData(ctx, spaceId);
  },
});

export const leaveSpace = internalMutation({
  args: { spaceId: v.id("spaces"), userId: v.string() },
  handler: async (ctx, { spaceId, userId }) => {
    const membership = await requireMember(ctx, spaceId, userId);
    const space = await ctx.db.get(spaceId);
    if (!space) throw new Error("Space not found.");
    const members = await ctx.db
      .query("spaceMembers")
      .withIndex("by_space_and_user", (q) => q.eq("spaceId", spaceId))
      .collect();
    if (membership.role === "owner") {
      const successor = members
        .filter((member) => member.userId !== userId)
        .sort((a, b) => a.joinedAt - b.joinedAt)[0];
      if (successor) {
        await ctx.db.patch(spaceId, { ownerId: successor.userId });
        await ctx.db.patch(successor._id, { role: "owner" });
      } else {
        await deleteSpaceData(ctx, spaceId);
        return;
      }
    }
    await ctx.db.delete(membership._id);
  },
});

export const removeMember = mutation({
  args: { spaceId: v.id("spaces"), userId: v.string() },
  handler: async (ctx, { spaceId, userId }) => {
    const identity = await requireIdentity(ctx);
    const space = await ctx.db.get(spaceId);
    if (!space || space.ownerId !== identity.subject) {
      throw new Error("Only the space owner can remove members.");
    }
    if (userId === identity.subject) {
      throw new Error("Owners must leave the space to transfer ownership.");
    }
    const membership = await ctx.db
      .query("spaceMembers")
      .withIndex("by_space_and_user", (q) =>
        q.eq("spaceId", spaceId).eq("userId", userId)
      )
      .first();
    if (!membership) throw new Error("That person is not a member of this space.");
    await ctx.db.delete(membership._id);
  },
});

export const regenerateInviteCode = mutation({
  args: { spaceId: v.id("spaces") },
  handler: async (ctx, { spaceId }) => {
    const identity = await requireIdentity(ctx);
    const space = await ctx.db.get(spaceId);
    if (!space || space.ownerId !== identity.subject) {
      throw new Error("Only the space owner can refresh the invite code.");
    }
    const inviteCode = await createInviteCode(ctx);
    await ctx.db.patch(spaceId, { inviteCode });
    return inviteCode;
  },
});
