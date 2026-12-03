"use client";

import Image from "next/image";
import { api } from "../../convex/_generated/api";
import type { Memory } from "@/lib/memory-types";
import { formatMemoryDate } from "@/lib/format-date";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CreateMemoryModal } from "@/components/create-memory-modal";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ShareMemoryModal } from "@/components/share-memory-modal";
import { MemoryCommentsSection, MemoryInteractionActions } from "@/components/memory-interactions";
import { UnlockGuard } from "@/components/security/unlock-guard";
import { LockRemovalVerificationDialog } from "@/components/security/lock-removal-verification-dialog";
import { PhotoLightbox } from "@/components/photo-lightbox";
import { MemoryAttachmentView } from "@/components/memory-attachment";
import type { LockVerificationProof } from "@/lib/security-types";
import { useVault } from "@/components/security/vault-context";
import { useAction, useMutation, useQuery } from "convex/react";
import { Bookmark, CalendarDays, Image as ImageIcon, LoaderCircle, LockKeyhole, LockKeyholeOpen, Pencil, Sparkles, Trash2 } from "lucide-react";
import { friendlyErrorMessage } from "@/lib/friendly-error";
import { useState } from "react";

export function MemoryCard({ memory }: { memory: Memory }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const profile = useQuery(api.profiles.getMyProfile, {});
  const isLocked = Boolean(memory.isLocked);
  const isFriendMemory = !memory.spaceId && memory.userId !== profile?.userId;
  const polaroid = profile?.cardStyle !== "modern";
  const decorated = polaroid && profile?.scrapbookDecorations !== false;
  const firstAttachment = memory.attachments?.[0];
  const attachmentCount = memory.storageIds.length + (memory.attachments?.length ?? 0);
  return (
    <>
      <article className={`group relative overflow-hidden rounded-3xl border border-border shadow-[0_8px_24px_rgba(27,18,33,0.07)] transition duration-300 hover:-translate-y-1 hover:rotate-[0.3deg] hover:shadow-[0_16px_34px_rgba(27,18,33,0.14)] ${polaroid ? "bg-card p-2 text-card-foreground" : "bg-card"}`}>
        <div>
          <div className={`relative overflow-hidden ${firstAttachment && ["audio", "file"].includes(firstAttachment.mediaType) ? "p-3" : "aspect-[4/3]"} ${polaroid ? "rounded-sm bg-muted" : "rounded-t-3xl bg-muted"}`}>
            {memory.imageUrls[0] ? (
              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="absolute inset-0 block size-full text-left"
                aria-label={isLocked ? "Open locked private memory" : `View memory: ${memory.title}`}
              >
                <Image
                  src={memory.imageUrls[0]}
                  alt={isLocked ? "Private memory photo" : memory.title}
                  fill
                  unoptimized
                  sizes="(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 25vw"
                  className={`object-cover transition duration-500 group-hover:scale-[1.03] ${isLocked ? "scale-105 blur-xl" : ""}`}
                />
              </button>
            ) : firstAttachment && !isLocked ? (
              <MemoryAttachmentView
                attachment={firstAttachment}
                memoryId={memory._id}
              />
            ) : (
              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="absolute inset-0 flex h-full w-full flex-col items-center justify-center gap-2 text-muted-foreground"
                aria-label={isLocked ? "Open locked private memory" : `View memory: ${memory.title}`}
              >
                <ImageIcon className="size-8 opacity-50" />
                <span className="text-xs">{isLocked ? "A private moment" : "A moment worth keeping"}</span>
              </button>
            )}
            {decorated && (
              <>
                <span aria-hidden="true" className="absolute left-5 top-2 z-10 h-4 w-11 -rotate-6 rounded-sm bg-[#fcd5ce]/85 shadow-sm" />
                <Sparkles aria-hidden="true" className="absolute bottom-3 left-3 z-10 size-4 text-amber-100 drop-shadow" />
              </>
            )}
            {isLocked && (
              <span className="absolute inset-0 flex items-center justify-center bg-foreground/15">
              <span className="flex size-11 items-center justify-center rounded-full bg-card/95 text-foreground shadow"><LockKeyhole className="size-5" /></span>
              </span>
            )}
            {attachmentCount > 1 && (
              <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white">
                {attachmentCount} keepsakes
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className={`block w-full space-y-3 p-4 text-left sm:p-5 ${polaroid ? "pb-6" : ""}`}
            aria-label={isLocked ? "Open locked private memory" : `View memory: ${memory.title}`}
          >
            <div className="flex items-center justify-between gap-2">
              {isLocked ? (
                <Badge variant="secondary">Private</Badge>
              ) : (
                <Badge variant="secondary">{memory.category}</Badge>
              )}
              {polaroid ? (
                <span className="font-handwriting text-lg">{isLocked ? "private" : formatMemoryDate(memory.date, { month: "short", day: "numeric", year: undefined })}</span>
              ) : (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <CalendarDays className="size-3.5" />
                  {isLocked ? "Private date" : formatMemoryDate(memory.date, { month: "short", day: "numeric", year: undefined })}
                </span>
              )}
            </div>
            <div>
              <h3 className="truncate font-semibold">{isLocked ? "A private memory" : memory.title}</h3>
              <p className="mt-1 line-clamp-2 min-h-10 text-sm leading-5 text-muted-foreground">
                {isLocked ? "Unlock to read this memory." : memory.description || "A little moment, saved for later."}
              </p>
            </div>
          </button>
        </div>
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-full bg-background/90 p-1.5 text-muted-foreground shadow-sm backdrop-blur">
          {!isLocked && <FavoriteButton memory={memory} />}
        </div>
        <MemoryInteractionActions
          memoryId={memory._id}
          onComment={() => setDetailsOpen(true)}
          onShare={!isLocked && !memory.spaceId && !isFriendMemory ? () => setShareOpen(true) : undefined}
        />
      </article>
      <MemoryDetailsDialog
        memory={memory}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
      {!isLocked && !memory.spaceId && (
        <ShareMemoryModal memory={memory} open={shareOpen} onOpenChange={setShareOpen} />
      )}
    </>
  );
}

function FavoriteButton({ memory }: { memory: Memory }) {
  const toggleFavorite = useMutation(api.memories.toggleFavorite);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function toggle(event: React.MouseEvent<HTMLButtonElement>) {
    event.stopPropagation();
    setBusy(true);
    setError("");
    try {
      await toggleFavorite({ id: memory._id });
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not update favorite."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        aria-label={memory.isFavorite ? "Remove from favorites" : "Add to favorites"}
        aria-pressed={memory.isFavorite}
        disabled={busy}
        onClick={toggle}
        className="flex items-center justify-center"
      >
        {busy ? (
          <LoaderCircle className="size-4 animate-spin" />
        ) : (
          <Bookmark className={`size-4 ${memory.isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
        )}
      </button>
      {error && <span role="alert" className="absolute right-0 top-full mt-2 max-w-[min(16rem,calc(100vw-2rem))] break-words rounded bg-background p-2 text-xs text-destructive shadow [overflow-wrap:anywhere]">{error}</span>}
    </>
  );
}

export function MemoryDetailsDialog({
  memory,
  open,
  onOpenChange,
}: {
  memory: Memory | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const deleteMemory = useAction(api.r2.deleteMemory);
  const toggleMemoryLock = useMutation(api.security.toggleMemoryLock);
  const profile = useQuery(api.profiles.getMyProfile, {});
  const security = useQuery(api.security.getMySecurity, {});
  const { isUnlocked, unlock } = useVault();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [lockVerificationOpen, setLockVerificationOpen] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [error, setError] = useState("");

  const scope = memory ? `memory:${memory._id}` : "";
  const allowed = !memory?.isLocked || isUnlocked(scope);
  const photoCount = memory?.imageUrls.filter(Boolean).length ?? 0;
  const photos = memory
    ? memory.imageUrls.flatMap((url, index) =>
        url
          ? [{
              src: url,
              alt: `${memory.title} photo ${index + 1}`,
              caption: `${memory.title} · Photo ${index + 1} of ${photoCount}`,
            }]
          : []
      )
    : [];

  async function handleDelete() {
    if (!memory || !window.confirm("Delete this memory and its photos? This cannot be undone.")) {
      return;
    }
    setDeleting(true);
    setError("");
    try {
      await deleteMemory({ id: memory._id });
      onOpenChange(false);
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not delete this memory."));
    } finally {
      setDeleting(false);
    }
  }

  if (!memory) return null;
  const currentMemory = memory;

  async function changeMemoryLock(
    isLocked: boolean,
    proof?: LockVerificationProof,
    reportVerificationFailure = false
  ) {
    setLockBusy(true);
    setError("");
    try {
      await toggleMemoryLock({ memoryId: currentMemory._id, isLocked, ...proof });
      if (isLocked) unlock(scope);
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not change the memory lock."));
      if (reportVerificationFailure) throw caught;
    } finally {
      setLockBusy(false);
    }
  }

  return (
    <>
      <UnlockGuard
        open={open && Boolean(memory.isLocked) && !allowed}
        scope={scope}
        title="A private memory"
        description="Use your device passkey or six-digit backup code to read this saved moment."
        onOpenChange={(nextOpen) => {
          if (!nextOpen) onOpenChange(false);
        }}
      />
      <Dialog open={open && allowed} onOpenChange={onOpenChange}>
        <DialogContent className="max-h-[90dvh] w-[95vw] overflow-y-auto rounded-3xl p-4 sm:max-w-[760px] sm:p-6">
          <div className="grid min-w-0 gap-5 md:grid-cols-2 md:gap-7">
            <div className="min-w-0 space-y-3">
              {photos.length ? (
                <div className="space-y-3">
                  {photos.map((photo, index) => (
                    <button
                      key={`${photo.src}-${index}`}
                      type="button"
                      onClick={() => {
                        setLightboxIndex(index);
                        setLightboxOpen(true);
                      }}
                      className="relative block aspect-[4/3] w-full overflow-hidden rounded-2xl bg-muted focus-visible:outline-2 focus-visible:outline-ring"
                      aria-label={`View photo ${index + 1} of ${photos.length} full screen`}
                    >
                      <Image
                        src={photo.src}
                        alt={photo.alt}
                        fill
                        unoptimized
                        sizes="(max-width: 768px) 100vw, 50vw"
                        className="object-cover transition-transform duration-300 hover:scale-[1.02]"
                      />
                    </button>
                  ))}
                </div>
              ) : !memory.attachments?.length ? (
                <div className="flex aspect-[4/3] items-center justify-center rounded-2xl bg-muted text-sm text-muted-foreground">
                  A moment worth keeping
                </div>
              ) : null}
              {memory.attachments?.map((attachment) => (
                <MemoryAttachmentView
                  key={attachment.r2Key}
                  attachment={attachment}
                  memoryId={memory._id}
                />
              ))}
            </div>
            <div className="min-w-0 space-y-4">
              <DialogHeader className="text-left">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant="secondary">{memory.category}</Badge>
                  <span className="text-sm text-muted-foreground">
                    {formatMemoryDate(memory.date)}
                  </span>
                </div>
                <DialogTitle className="break-words pr-8 text-2xl">{memory.title}</DialogTitle>
                <DialogDescription className="whitespace-pre-wrap break-words text-left">
                  {memory.description || "No story added yet."}
                </DialogDescription>
              </DialogHeader>
              <MemoryInteractionActions
                memoryId={memory._id}
                onComment={() => document.getElementById(`memory-comment-${memory._id}`)?.focus()}
                onShare={!memory.spaceId && memory.userId === profile?.userId ? () => setSharing(true) : undefined}
              />
              <MemoryCommentsSection
                memoryId={memory._id}
                active={open && allowed}
                compact
              />
              {error && (
                <p role="alert" className="max-w-full break-words text-sm text-destructive [overflow-wrap:anywhere]">
                  {error}
                </p>
              )}
              <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                {memory.spaceId === undefined && memory.userId === profile?.userId && (security?.hasPin || security?.hasPasskey) && (
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={lockBusy}
                    onClick={() => {
                      if (memory.isLocked) setLockVerificationOpen(true);
                      else void changeMemoryLock(true);
                    }}
                  >
                    {memory.isLocked ? <LockKeyholeOpen className="size-4" /> : <LockKeyhole className="size-4" />}
                    {memory.isLocked ? "Remove lock" : "Lock"}
                  </Button>
                )}
                {memory.userId === profile?.userId || Boolean(memory.spaceId) ? (
                  <>
                    <Button variant="destructive" size="sm" onClick={handleDelete} disabled={deleting}>
                      {deleting ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                      Delete
                    </Button>
                    <Button size="sm" className="ml-auto" onClick={() => {
                      onOpenChange(false);
                      setEditing(true);
                    }}>
                      <Pencil className="size-4" /> Edit
                    </Button>
                  </>
                ) : null}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
      {!memory.spaceId && <ShareMemoryModal memory={memory} open={sharing} onOpenChange={setSharing} />}
      <LockRemovalVerificationDialog
        open={lockVerificationOpen}
        target={`memory:${memory._id}`}
        title={`remove the lock from ${memory.title}`}
        onOpenChange={setLockVerificationOpen}
        onVerified={(proof) => changeMemoryLock(false, proof, true)}
      />
      <CreateMemoryModal
        open={editing}
        onOpenChange={setEditing}
        memory={memory}
      />
      <PhotoLightbox
        open={lightboxOpen && allowed}
        photos={photos}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onOpenChange={setLightboxOpen}
      />
    </>
  );
}

export { formatMemoryDate };
