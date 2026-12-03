"use client";

import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import Image from "next/image";
import { PhotoLightbox } from "@/components/photo-lightbox";
import { formatFileSize, type MemoryAttachment } from "@/lib/media";
import { useAction } from "convex/react";
import { AudioLines, Download, FileText, Image as ImageIcon, LoaderCircle, Video } from "lucide-react";
import { useEffect, useState } from "react";

export function MemoryAttachmentView({
  attachment,
  memoryId,
  shareToken,
}: {
  attachment: MemoryAttachment;
  memoryId?: Id<"memories">;
  shareToken?: string;
}) {
  const getAttachmentUrl = useAction(api.r2.getAttachmentUrl);
  const getSharedAttachmentUrl = useAction(api.r2.getSharedAttachmentUrl);
  const [resolved, setResolved] = useState<{
    key: string;
    url?: string;
    error?: string;
  } | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const requestKey = `${shareToken ?? ""}:${memoryId ?? ""}:${attachment.r2Key}`;

  useEffect(() => {
    let active = true;
    const request = shareToken
      ? getSharedAttachmentUrl({ token: shareToken, r2Key: attachment.r2Key })
      : memoryId
        ? getAttachmentUrl({ memoryId, r2Key: attachment.r2Key })
        : Promise.reject(new Error("This attachment is unavailable."));
    void request.then(
      (signedUrl) => {
        if (active) setResolved({ key: requestKey, url: signedUrl });
      },
      (caught: unknown) => {
        if (active) {
          setResolved({
            key: requestKey,
            error:
              caught instanceof Error
                ? caught.message
                : "Could not open this attachment.",
          });
        }
      }
    );
    return () => {
      active = false;
    };
  }, [
    attachment.r2Key,
    getAttachmentUrl,
    getSharedAttachmentUrl,
    memoryId,
    requestKey,
    shareToken,
  ]);

  const url = resolved?.key === requestKey ? resolved.url : undefined;
  const error = resolved?.key === requestKey ? resolved.error : undefined;

  if (error) {
    return (
      <p role="alert" className="rounded-2xl bg-destructive/10 p-3 text-xs text-destructive">
        {error}
      </p>
    );
  }
  if (!url) {
    return (
      <div className="grid min-h-20 place-items-center rounded-2xl bg-muted/50 text-muted-foreground">
        <LoaderCircle className="size-5 animate-spin" />
      </div>
    );
  }

  if (attachment.mediaType === "image") {
    return (
      <>
        <button
          type="button"
          onClick={() => setLightboxOpen(true)}
          className="group relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-muted focus-visible:outline-2 focus-visible:outline-ring"
          aria-label={`View ${attachment.fileName} full screen`}
        >
          <Image
            src={url}
            alt={attachment.fileName}
            fill
            unoptimized
            sizes="(max-width: 640px) 100vw, 50vw"
            className="object-cover transition-transform duration-300 group-hover:scale-[1.02]"
          />
        </button>
        <PhotoLightbox
          open={lightboxOpen}
          photos={[
            {
              src: url,
              alt: attachment.fileName,
              caption: `${attachment.fileName} · ${formatFileSize(attachment.sizeBytes)}`,
            },
          ]}
          index={0}
          onIndexChange={() => undefined}
          onOpenChange={setLightboxOpen}
        />
      </>
    );
  }

  if (attachment.mediaType === "video") {
    return (
      <video
        src={url}
        controls
        playsInline
        preload="metadata"
        className="w-full rounded-2xl bg-black"
        aria-label={attachment.fileName}
      />
    );
  }

  if (attachment.mediaType === "audio") {
    return (
      <div className="flex items-center gap-3 rounded-2xl border border-primary/15 bg-gradient-to-br from-primary/10 to-accent/20 p-4">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-card text-primary shadow-sm">
          <AudioLines className="size-5" />
        </span>
        <div className="min-w-0 flex-1 space-y-2">
          <p className="truncate text-sm font-medium">{attachment.fileName}</p>
          <audio src={url} controls preload="metadata" className="h-9 w-full" />
        </div>
      </div>
    );
  }

  return (
    <a
      href={url}
      download={attachment.fileName}
      target="_blank"
      rel="noreferrer"
      className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 transition hover:bg-muted/60"
    >
      <FileText className="size-5 shrink-0 text-primary" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{attachment.fileName}</span>
        <span className="text-xs text-muted-foreground">{formatFileSize(attachment.sizeBytes)}</span>
      </span>
      <Download className="size-4 shrink-0 text-muted-foreground" />
    </a>
  );
}

export function AttachmentPlaceholder({
  mediaType,
  fileName,
}: {
  mediaType: MemoryAttachment["mediaType"];
  fileName: string;
}) {
  const Icon =
    mediaType === "video"
      ? Video
      : mediaType === "audio"
        ? AudioLines
        : mediaType === "file"
          ? FileText
          : ImageIcon;
  return (
    <div className="flex min-w-0 items-center gap-2 rounded-xl bg-muted/60 p-3">
      <Icon className="size-4 shrink-0 text-primary" />
      <span className="min-w-0 truncate text-xs">{fileName}</span>
    </div>
  );
}
