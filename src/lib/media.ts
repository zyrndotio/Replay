export type MediaType = "image" | "video" | "audio" | "file";

export type MemoryAttachment = {
  r2Key: string;
  url: string;
  fileName: string;
  mimeType: string;
  mediaType: MediaType;
  sizeBytes: number;
};

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MAX_AUDIO_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_OR_FILE_BYTES = 25 * 1024 * 1024;
const DOCUMENT_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const DOCUMENT_EXTENSIONS = /\.(pdf|txt|doc|docx)$/i;

export function getUploadMimeType(file: File) {
  if (file.type) return file.type;
  const extension = file.name.toLowerCase().split(".").pop();
  if (extension === "pdf") return "application/pdf";
  if (extension === "txt") return "text/plain";
  if (extension === "doc") return "application/msword";
  if (extension === "docx") {
    return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  }
  return "";
}

export function getMediaType(file: File): MediaType | null {
  const mimeType = getUploadMimeType(file);
  if (mimeType.startsWith("image/")) return "image";
  if (mimeType.startsWith("video/")) return "video";
  if (mimeType.startsWith("audio/")) return "audio";
  if (DOCUMENT_TYPES.has(mimeType) || DOCUMENT_EXTENSIONS.test(file.name)) {
    return "file";
  }
  return null;
}

export function validateMediaFile(file: File) {
  const mediaType = getMediaType(file);
  if (!mediaType) {
    return {
      mediaType: null,
      message: `${file.name} is not a supported photo, video, audio clip, or document.`,
    };
  }
  const limit =
    mediaType === "audio"
      ? MAX_AUDIO_BYTES
      : mediaType === "image"
        ? MAX_IMAGE_BYTES
        : MAX_VIDEO_OR_FILE_BYTES;
  if (file.size > limit) {
    return {
      mediaType: null,
      message: `${file.name} exceeds the ${Math.round(limit / 1024 / 1024)} MB ${mediaType} limit.`,
    };
  }
  if (
    mediaType === "file" &&
    !DOCUMENT_TYPES.has(getUploadMimeType(file)) &&
    !DOCUMENT_EXTENSIONS.test(file.name)
  ) {
    return { mediaType: null, message: `${file.name} is not a supported document.` };
  }
  return { mediaType, message: "" };
}

export async function optimizeImage(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1440 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) {
    bitmap.close();
    throw new Error("Could not prepare this photo for saving.");
  }
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  let quality = 0.82;
  let blob: Blob | null = null;
  for (let attempt = 0; attempt < 7; attempt += 1) {
    blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/webp", quality)
    );
    if (!blob) throw new Error(`Could not compress ${file.name}.`);
    if (blob.size <= 200 * 1024) break;
    quality *= 0.82;
  }
  if (!blob) throw new Error(`Could not compress ${file.name}.`);
  const baseName = file.name.replace(/\.[^.]+$/, "") || "replay-photo";
  return new File([blob], `${baseName}.webp`, {
    type: "image/webp",
    lastModified: file.lastModified,
  });
}

export function formatFileSize(sizeBytes: number) {
  if (sizeBytes >= 1024 * 1024) {
    return `${(sizeBytes / (1024 * 1024)).toFixed(1)} MB`;
  }
  return `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
}
