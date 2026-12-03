"use node";

import {
  DeleteObjectsCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalAction } from "./_generated/server";

const mediaTypeValidator = v.union(
  v.literal("image"),
  v.literal("video"),
  v.literal("audio"),
  v.literal("file")
);
const attachmentValidator = v.object({
  r2Key: v.string(),
  url: v.string(),
  fileName: v.string(),
  mimeType: v.string(),
  mediaType: mediaTypeValidator,
  sizeBytes: v.number(),
});

function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucketName = process.env.R2_BUCKET_NAME;
  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    throw new Error(
      "R2 storage is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME in Convex."
    );
  }
  return { accountId, accessKeyId, secretAccessKey, bucketName };
}

function createR2Client() {
  const { accountId, accessKeyId, secretAccessKey } = getR2Config();
  return new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function validateFile(file: {
  fileName: string;
  mimeType: string;
  mediaType: "image" | "video" | "audio" | "file";
  sizeBytes: number;
}) {
  const fileName = file.fileName.trim().replace(/[\\/]/g, "_");
  if (!fileName || fileName.length > 200) {
    throw new Error("File names must be between 1 and 200 characters.");
  }
  const imageTypes = new Set(["image/webp"]);
  const fileTypes = new Set([
    "application/pdf",
    "text/plain",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ]);
  const allowed =
    (file.mediaType === "image" && imageTypes.has(file.mimeType)) ||
    (file.mediaType === "video" && file.mimeType.startsWith("video/")) ||
    (file.mediaType === "audio" && file.mimeType.startsWith("audio/")) ||
    (file.mediaType === "file" && fileTypes.has(file.mimeType));
  if (!allowed) throw new Error(`${fileName} is not a supported file type.`);
  const limit =
    file.mediaType === "audio"
      ? 10 * 1024 * 1024
      : file.mediaType === "image"
        ? 10 * 1024 * 1024
        : 25 * 1024 * 1024;
  if (!Number.isSafeInteger(file.sizeBytes) || file.sizeBytes <= 0 || file.sizeBytes > limit) {
    throw new Error(`${fileName} exceeds the ${Math.round(limit / 1024 / 1024)} MB file limit.`);
  }
  return fileName;
}

export const generateUploadUrls = action({
  args: {
    spaceId: v.optional(v.id("spaces")),
    files: v.array(
      v.object({
        fileName: v.string(),
        mimeType: v.string(),
        mediaType: mediaTypeValidator,
        sizeBytes: v.number(),
      })
    ),
  },
  handler: async (ctx, { spaceId, files }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before adding attachments.");
    if (files.length === 0 || files.length > 12) {
      throw new Error("Choose between 1 and 12 attachments at a time.");
    }
    const preparedFiles = files.map((file) => ({
      ...file,
      fileName: validateFile(file),
    }));
    const totalBytes = preparedFiles.reduce((sum, file) => sum + file.sizeBytes, 0);
    await ctx.runQuery(internal.mediaAccess.checkUploadQuota, {
      userId: identity.subject,
      spaceId,
      totalBytes,
    });
    const { bucketName } = getR2Config();
    const client = createR2Client();
    return Promise.all(
      preparedFiles.map(async (file) => {
        const r2Key = `users/${encodeURIComponent(identity.subject)}/${crypto.randomUUID()}`;
        const uploadUrl = await getSignedUrl(
          client,
          new PutObjectCommand({
            Bucket: bucketName,
            Key: r2Key,
            ContentType: file.mimeType,
          }),
          { expiresIn: 600 }
        );
        return {
          uploadUrl,
          attachment: {
            r2Key,
            url: `r2://${r2Key}`,
            fileName: file.fileName,
            mimeType: file.mimeType,
            mediaType: file.mediaType,
            sizeBytes: file.sizeBytes,
          },
        };
      })
    );
  },
});

export const updateMemory = action({
  args: {
    id: v.id("memories"),
    title: v.optional(v.string()),
    description: v.optional(v.string()),
    date: v.optional(v.number()),
    category: v.optional(v.string()),
    storageIds: v.optional(v.array(v.id("_storage"))),
    attachments: v.optional(v.array(attachmentValidator)),
    audience: v.optional(
      v.union(v.literal("private"), v.literal("space"), v.literal("friends"))
    ),
  },
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before editing a memory.");
    const removedKeys = await ctx.runQuery(
      internal.memories.getUpdateR2RemovalKeys,
      {
        id: args.id,
        userId: identity.subject,
        keepKeys: (args.attachments ?? []).map((attachment) => attachment.r2Key),
      }
    );
    await ctx.runMutation(internal.memories.updateMemory, {
      ...args,
      userId: identity.subject,
    });
    if (removedKeys.length) {
      await ctx.runAction(internal.r2.deleteObjects, { keys: removedKeys });
    }
  },
});

export const deleteMemory = action({
  args: { id: v.id("memories") },
  handler: async (ctx, { id }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before deleting a memory.");
    const keys = await ctx.runQuery(internal.memories.getDeleteR2Keys, {
      id,
      userId: identity.subject,
    });
    if (keys.length) await ctx.runAction(internal.r2.deleteObjects, { keys });
    await ctx.runMutation(internal.memories.deleteMemory, {
      id,
      userId: identity.subject,
    });
  },
});

const spaceProofValidator = {
  spaceId: v.id("spaces"),
  pinHash: v.optional(v.string()),
  passkeyAssertion: v.optional(
    v.object({
      credentialId: v.string(),
      clientDataJSON: v.string(),
      authenticatorData: v.string(),
      signature: v.string(),
    })
  ),
};

export const deleteSpace = action({
  args: spaceProofValidator,
  handler: async (ctx, { spaceId, pinHash, passkeyAssertion }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before deleting a space.");
    await ctx.runMutation(internal.spaces.verifySpaceRemoval, {
      spaceId,
      userId: identity.subject,
      kind: "delete",
      pinHash,
      passkeyAssertion,
    });
    const keys = await ctx.runQuery(internal.spaces.getSpaceR2Keys, {
      spaceId,
      userId: identity.subject,
    });
    if (keys.length) await ctx.runAction(internal.r2.deleteObjects, { keys });
    await ctx.runMutation(internal.spaces.deleteSpace, {
      spaceId,
      userId: identity.subject,
    });
  },
});

export const leaveSpace = action({
  args: spaceProofValidator,
  handler: async (ctx, { spaceId, pinHash, passkeyAssertion }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before leaving a space.");
    await ctx.runMutation(internal.spaces.verifySpaceRemoval, {
      spaceId,
      userId: identity.subject,
      kind: "leave",
      pinHash,
      passkeyAssertion,
    });
    const keys = await ctx.runQuery(internal.spaces.getLeaveSpaceR2Keys, {
      spaceId,
      userId: identity.subject,
    });
    if (keys.length) await ctx.runAction(internal.r2.deleteObjects, { keys });
    await ctx.runMutation(internal.spaces.leaveSpace, {
      spaceId,
      userId: identity.subject,
    });
  },
});

export const getAttachmentUrl = action({
  args: { memoryId: v.id("memories"), r2Key: v.string() },
  handler: async (ctx, { memoryId, r2Key }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in to view this attachment.");
    await ctx.runQuery(internal.mediaAccess.authorizeAttachment, {
      userId: identity.subject,
      memoryId,
      r2Key,
    });
    const { bucketName } = getR2Config();
    return getSignedUrl(
      createR2Client(),
      new GetObjectCommand({ Bucket: bucketName, Key: r2Key }),
      { expiresIn: 900 }
    );
  },
});

export const getSharedAttachmentUrl = action({
  args: { token: v.string(), r2Key: v.string() },
  handler: async (ctx, { token, r2Key }) => {
    await ctx.runQuery(internal.mediaAccess.authorizeSharedAttachment, {
      token,
      r2Key,
    });
    const { bucketName } = getR2Config();
    return getSignedUrl(
      createR2Client(),
      new GetObjectCommand({ Bucket: bucketName, Key: r2Key }),
      { expiresIn: 900 }
    );
  },
});

export const discardUploads = action({
  args: { keys: v.array(v.string()) },
  handler: async (ctx, { keys }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before removing uploaded files.");
    const prefix = `users/${encodeURIComponent(identity.subject)}/`;
    if (keys.some((key) => !key.startsWith(prefix))) {
      throw new Error("One or more uploads could not be verified.");
    }
    await ctx.runAction(internal.r2.deleteObjects, { keys });
  },
});

export const deleteObjects = internalAction({
  args: { keys: v.array(v.string()) },
  handler: async (_ctx, { keys }) => {
    if (keys.length === 0) return;
    const { bucketName } = getR2Config();
    const client = createR2Client();
    for (let offset = 0; offset < keys.length; offset += 1000) {
      const batch = keys.slice(offset, offset + 1000);
      const result = await client.send(
        new DeleteObjectsCommand({
          Bucket: bucketName,
          Delete: { Objects: batch.map((Key) => ({ Key })), Quiet: false },
        })
      );
      if (result.Errors?.length) {
        throw new Error(
          `Could not remove ${result.Errors.length} media file${result.Errors.length === 1 ? "" : "s"} from R2.`
        );
      }
    }
  },
});

export const deleteMyAccount = action({
  args: {
    confirmation: v.literal("DELETE"),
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
  handler: async (ctx, { confirmation, pinHash, passkeyAssertion }) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before deleting your account.");
    await ctx.runMutation(internal.accounts.verifyAccountDeletion, {
      userId: identity.subject,
      confirmation,
      pinHash,
      passkeyAssertion,
    });
    const keys = await ctx.runQuery(internal.mediaAccess.getAccountDeletionKeys, {
      userId: identity.subject,
    });
    if (keys.length > 0) {
      await ctx.runAction(internal.r2.deleteObjects, { keys });
    }
    await ctx.runMutation(internal.accounts.deleteAccountData, {
      userId: identity.subject,
    });
  },
});
