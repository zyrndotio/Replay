import type { Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";

export const PERSONAL_STORAGE_LIMIT = 5 * 1024 * 1024 * 1024;
export const SPACE_STORAGE_LIMIT = 10 * 1024 * 1024 * 1024;

async function getLegacyStorageBytes(
  ctx: QueryCtx | MutationCtx,
  storageIds: Id<"_storage">[]
) {
  const metadata = await Promise.all(
    storageIds.map((storageId) => ctx.storage.getMetadata(storageId))
  );
  return metadata.reduce((total, item) => total + (item?.size ?? 0), 0);
}

export async function getStorageUsage(
  ctx: QueryCtx | MutationCtx,
  userId: string,
  spaceId?: Id<"spaces">
) {
  let memories;
  let limitBytes: number;
  if (spaceId) {
    const [space, membership] = await Promise.all([
      ctx.db.get(spaceId),
      ctx.db
        .query("spaceMembers")
        .withIndex("by_space_and_user", (q) =>
          q.eq("spaceId", spaceId).eq("userId", userId)
        )
        .first(),
    ]);
    if (!space || !membership) throw new Error("You are not a member of this space.");
    limitBytes = space.storageLimitBytes ?? SPACE_STORAGE_LIMIT;
    memories = await ctx.db
      .query("memories")
      .withIndex("by_space_and_date", (q) => q.eq("spaceId", spaceId))
      .collect();
  } else {
    const [profile, allMemories] = await Promise.all([
      ctx.db
        .query("userProfiles")
        .withIndex("by_user", (q) => q.eq("userId", userId))
        .first(),
      ctx.db
        .query("memories")
        .withIndex("by_user_and_date", (q) => q.eq("userId", userId))
        .collect(),
    ]);
    limitBytes = profile?.storageLimitBytes ?? PERSONAL_STORAGE_LIMIT;
    memories = allMemories.filter((memory) => !memory.spaceId);
  }
  const [attachmentBytes, legacyBytes] = await Promise.all([
    Promise.resolve(
      memories.reduce(
        (total, memory) =>
          total +
          (memory.attachments ?? []).reduce(
            (sum, attachment) => sum + attachment.sizeBytes,
            0
          ),
        0
      )
    ),
    getLegacyStorageBytes(
      ctx,
      memories.flatMap((memory) => memory.storageIds)
    ),
  ]);
  return { limitBytes, usedBytes: attachmentBytes + legacyBytes };
}

export async function assertStorageAvailable(
  ctx: QueryCtx | MutationCtx,
  userId: string,
  spaceId: Id<"spaces"> | undefined,
  additionalBytes: number,
  excludedMemoryId?: Id<"memories">
) {
  if (!Number.isSafeInteger(additionalBytes) || additionalBytes < 0) {
    throw new Error("The selected files have an invalid size.");
  }
  const { limitBytes, usedBytes } = await getStorageUsage(ctx, userId, spaceId);
  let excludedBytes = 0;
  if (excludedMemoryId) {
    const memory = await ctx.db.get(excludedMemoryId);
    if (memory) {
      excludedBytes =
        (memory.attachments ?? []).reduce(
          (sum, attachment) => sum + attachment.sizeBytes,
          0
        ) +
        (await getLegacyStorageBytes(ctx, memory.storageIds));
    }
  }
  const availableBytes = Math.max(0, limitBytes - (usedBytes - excludedBytes));
  if (additionalBytes > availableBytes) {
    throw new Error(
      `This upload exceeds the available storage. ${formatBytes(availableBytes)} remain.`
    );
  }
  return { limitBytes, usedBytes: usedBytes - excludedBytes, availableBytes };
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024 * 1024) {
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(1)} GB`;
  }
  if (bytes >= 1024 * 1024) return `${Math.ceil(bytes / (1024 * 1024))} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}
