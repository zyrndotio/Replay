"use client";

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
import { useVault } from "@/components/security/vault-context";
import { useMutation, useQuery } from "convex/react";
import { Bookmark, CalendarDays, Image as ImageIcon, LoaderCircle, LockKeyhole, LockKeyholeOpen, Pencil, Share2, Sparkles, Trash2 } from "lucide-react";
import { useState } from "react";

export function MemoryCard({ memory }: { memory: Memory }) {
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const profile = useQuery(api.profiles.getMyProfile, {});
  const isLocked = Boolean(memory.isLocked);
  const polaroid = profile?.cardStyle !== "modern";
  const decorated = polaroid && profile?.scrapbookDecorations !== false;
  return (
    <>
      <article className={`group relative overflow-hidden rounded-3xl border border-border shadow-[0_8px_24px_rgba(74,49,38,0.08)] transition duration-300 hover:-translate-y-1 hover:rotate-[0.3deg] hover:shadow-[0_16px_34px_rgba(74,49,38,0.15)] ${polaroid ? "bg-white p-2 text-[#3d342e]" : "bg-card"}`}>
        <button
          type="button"
          onClick={() => setDetailsOpen(true)}
          className="block w-full text-left"
          aria-label={isLocked ? "Open locked private memory" : `View memory: ${memory.title}`}
        >
          <div className={`relative aspect-[4/3] overflow-hidden ${polaroid ? "rounded-sm bg-[#f7eee3]" : "rounded-t-3xl bg-muted"}`}>
            {memory.imageUrls[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={memory.imageUrls[0]}
                alt={isLocked ? "Private memory photo" : memory.title}
                className={`h-full w-full object-cover transition duration-500 group-hover:scale-[1.03] ${isLocked ? "scale-105 blur-xl" : ""}`}
              />
            ) : (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-muted-foreground">
                <ImageIcon className="size-8 opacity-50" />
                <span className="text-xs">{isLocked ? "A private moment" : "A moment worth keeping"}</span>
              </div>
            )}
            {decorated && (
              <>
                <span aria-hidden="true" className="absolute left-5 top-2 z-10 h-4 w-11 -rotate-6 rounded-sm bg-[#fcd5ce]/85 shadow-sm" />
                <Sparkles aria-hidden="true" className="absolute bottom-3 left-3 z-10 size-4 text-amber-100 drop-shadow" />
              </>
            )}
            {isLocked && (
              <span className="absolute inset-0 flex items-center justify-center bg-[#3d342e]/15">
                <span className="flex size-11 items-center justify-center rounded-full bg-white/90 text-[#5b4940] shadow"><LockKeyhole className="size-5" /></span>
              </span>
            )}
            {memory.storageIds.length > 1 && (
              <span className="absolute bottom-3 right-3 rounded-full bg-black/65 px-2.5 py-1 text-xs font-medium text-white">
                {memory.storageIds.length} photos
              </span>
            )}
          </div>
          <div className={`space-y-3 p-3 sm:p-4 ${polaroid ? "pb-5" : "p-4 sm:p-5"}`}>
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
          </div>
        </button>
        <div className="absolute right-3 top-3 z-10 flex items-center gap-1 rounded-full bg-background/90 p-1.5 text-muted-foreground shadow-sm backdrop-blur">
          {!isLocked && <FavoriteButton memory={memory} />}
        </div>
        <MemoryInteractionActions
          memoryId={memory._id}
          onComment={() => setDetailsOpen(true)}
          onShare={!isLocked && !memory.spaceId ? () => setShareOpen(true) : undefined}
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
      setError(caught instanceof Error ? caught.message : "Could not update favorite.");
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
      {error && <span role="alert" className="absolute right-0 top-full mt-2 w-40 rounded bg-background p-2 text-xs text-destructive shadow">{error}</span>}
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
  const deleteMemory = useMutation(api.memories.deleteMemory);
  const toggleMemoryLock = useMutation(api.security.toggleMemoryLock);
  const security = useQuery(api.security.getMySecurity, {});
  const { isUnlocked, unlock } = useVault();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [error, setError] = useState("");

  const scope = memory ? `memory:${memory._id}` : "";
  const allowed = !memory?.isLocked || isUnlocked(scope);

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
      setError(caught instanceof Error ? caught.message : "Could not delete this memory.");
    } finally {
      setDeleting(false);
    }
  }

  if (!memory) return null;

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
        <DialogContent className="max-h-[90dvh] max-w-3xl overflow-y-auto rounded-3xl p-0">
          <DialogHeader className="px-6 pt-6">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="secondary">{memory.category}</Badge>
              <span className="text-sm text-muted-foreground">
                {formatMemoryDate(memory.date)}
              </span>
            </div>
            <DialogTitle className="pr-8 text-2xl">{memory.title}</DialogTitle>
            <DialogDescription className="whitespace-pre-wrap text-left">
              {memory.description || "No story added yet."}
            </DialogDescription>
          </DialogHeader>
          {memory.imageUrls.some(Boolean) && (
            <div className="grid gap-2 px-6 sm:grid-cols-2">
              {memory.imageUrls.map((url, index) =>
                url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={`${memory.storageIds[index]}-${index}`}
                    src={url}
                    alt={`${memory.title} photo ${index + 1}`}
                    className="max-h-[28rem] w-full rounded-2xl bg-muted object-cover"
                  />
                ) : null
              )}
            </div>
          )}
          <MemoryCommentsSection memoryId={memory._id} active={open && allowed} />
          {error && <p role="alert" className="px-6 text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-between gap-2 border-t border-border px-6 py-4">
            <div className="flex flex-wrap gap-2">
              {memory.spaceId === undefined && security?.hasPin && (
                <Button variant="outline" disabled={lockBusy} onClick={async () => {
                  setLockBusy(true);
                  setError("");
                  try {
                    await toggleMemoryLock({ memoryId: memory._id, isLocked: !memory.isLocked });
                    if (!memory.isLocked) unlock(scope);
                  } catch (caught) {
                    setError(caught instanceof Error ? caught.message : "Could not change the memory lock.");
                  } finally {
                    setLockBusy(false);
                  }
                }}>
                  {memory.isLocked ? <LockKeyholeOpen className="size-4" /> : <LockKeyhole className="size-4" />}
                  {memory.isLocked ? "Unlock memory" : "Lock memory"}
                </Button>
              )}
              {!memory.spaceId && (
                <Button variant="outline" onClick={() => setSharing(true)}><Share2 className="size-4" /> Share</Button>
              )}
              <Button variant="destructive" onClick={handleDelete} disabled={deleting}>
                {deleting ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}
                Delete
              </Button>
            </div>
            <Button onClick={() => {
              onOpenChange(false);
              setEditing(true);
            }}>
              <Pencil className="size-4" /> Edit memory
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {!memory.spaceId && <ShareMemoryModal memory={memory} open={sharing} onOpenChange={setSharing} />}
      <CreateMemoryModal
        open={editing}
        onOpenChange={setEditing}
        memory={memory}
      />
    </>
  );
}

export { formatMemoryDate };
