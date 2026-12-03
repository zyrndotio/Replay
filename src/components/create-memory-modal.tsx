"use client";

import Image from "next/image";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { Memory } from "@/lib/memory-types";
import { useSpaceContext } from "@/components/spaces/space-context";
import { MEMORY_CATEGORIES } from "@/lib/categories";
import { checkTextSafety, CONTENT_SAFETY_MESSAGE, notifyModerationToast } from "@/lib/moderation";
import { checkImageSafety } from "@/lib/image-moderation";
import {
  formatFileSize,
  getMediaType,
  getUploadMimeType,
  optimizeImage,
  validateMediaFile,
} from "@/lib/media";
import type { MemoryAttachment, MediaType } from "@/lib/media";
import { friendlyErrorMessage } from "@/lib/friendly-error";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useMutation, useQuery } from "convex/react";
import { AudioLines, FileText, ImagePlus, LoaderCircle, Video, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAction } from "convex/react";

type CreateMemoryModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  memory?: Memory;
};

function localDateValue(timestamp?: number) {
  const date = timestamp ? new Date(timestamp) : new Date();
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function CreateMemoryModal({
  open,
  onOpenChange,
  memory,
}: CreateMemoryModalProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto rounded-3xl p-0">
        {open && (
          <MemoryEditor
            memory={memory}
            onCancel={() => onOpenChange(false)}
            onSaved={() => onOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function MemoryEditor({
  memory,
  onCancel,
  onSaved,
}: {
  memory?: Memory;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const generateUploadUrls = useAction(api.r2.generateUploadUrls);
  const discardUploads = useAction(api.r2.discardUploads);
  const createMemory = useMutation(api.memories.createMemory);
  const updateMemory = useAction(api.r2.updateMemory);
  const toggleMemoryLock = useMutation(api.security.toggleMemoryLock);
  const security = useQuery(api.security.getMySecurity, {});
  const { activeSpaceId } = useSpaceContext();
  const userCategories = useQuery(api.memories.getUserCategories, {
    spaceId: activeSpaceId ?? undefined,
  });
  const categoryOptions = [...new Set([...MEMORY_CATEGORIES, ...(userCategories ?? [])])];
  const [title, setTitle] = useState(memory?.title ?? "");
  const [description, setDescription] = useState(memory?.description ?? "");
  const [date, setDate] = useState(localDateValue(memory?.date));
  const [category, setCategory] = useState<string>(
    memory?.category ?? MEMORY_CATEGORIES[0]
  );
  const [storageIds, setStorageIds] = useState<Id<"_storage">[]>(
    memory?.storageIds ?? []
  );
  const [attachments, setAttachments] = useState<MemoryAttachment[]>(
    memory?.attachments ?? []
  );
  const [audience, setAudience] = useState<"private" | "friends">(
    memory?.audience === "friends" ? "friends" : "private"
  );
  const [files, setFiles] = useState<{ file: File; previewUrl: string }[]>([]);
  const filesRef = useRef(files);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [lockMemory, setLockMemory] = useState(memory?.isLocked ?? false);

  useEffect(() => {
    return () => filesRef.current.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl));
  }, []);

  async function uploadFiles() {
    const preparedFiles = await Promise.all(
      files.map(async ({ file }) => {
        const validation = validateMediaFile(file);
        if (!validation.mediaType) throw new Error(validation.message);
        const optimized =
          validation.mediaType === "image" ? await optimizeImage(file) : file;
        const mediaType = getMediaType(optimized);
        if (!mediaType) throw new Error(`${file.name} is not a supported attachment.`);
        return { file: optimized, mediaType };
      })
    );
    if (preparedFiles.length === 0) return [];
    const signedUploads = await generateUploadUrls({
      spaceId: memory?.spaceId ?? activeSpaceId ?? undefined,
      files: preparedFiles.map(({ file, mediaType }) => ({
        fileName: file.name,
        mimeType: getUploadMimeType(file),
        mediaType,
        sizeBytes: file.size,
      })),
    });
    const uploadedKeys: string[] = [];
    try {
      for (const [index, upload] of signedUploads.entries()) {
        const file = preparedFiles[index].file;
        const response = await fetch(upload.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": getUploadMimeType(file) },
          body: file,
        });
        if (!response.ok) {
          throw new Error(`Could not upload ${file.name}. Please try again.`);
        }
        uploadedKeys.push(upload.attachment.r2Key);
      }
    } catch (caught) {
      if (uploadedKeys.length) await discardUploads({ keys: uploadedKeys });
      throw caught;
    }
    return signedUploads.map(({ attachment }) => attachment as MemoryAttachment);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    let uploadedAttachments: MemoryAttachment[] = [];
    let memorySaved = false;
    try {
      if (!checkTextSafety(`${title}\n${description}\n${category}`)) {
        notifyModerationToast();
        setError(CONTENT_SAFETY_MESSAGE);
        return;
      }
      if (storageIds.length + attachments.length + files.length > 12) {
        setError("A memory can hold up to 12 attachments.");
        return;
      }
      for (const { file } of files) {
        if (getMediaType(file) !== "image") continue;
        const result = await checkImageSafety(file);
        if (!result.safe) {
          setError(result.message);
          return;
        }
      }
      uploadedAttachments = await uploadFiles();
      const timestamp = new Date(`${date}T12:00:00`).getTime();
      const nextAttachments = [...attachments, ...uploadedAttachments];
      let memoryId = memory?._id;
      if (memory) {
        await updateMemory({
          id: memory._id,
          title: title.trim(),
          description: description.trim(),
          date: timestamp,
          category,
          storageIds,
          attachments: nextAttachments,
          audience: memory.spaceId ? "space" : audience,
        });
      } else {
        memoryId = await createMemory({
          title: title.trim(),
          description: description.trim(),
          date: timestamp,
          category,
          storageIds,
          spaceId: activeSpaceId ?? undefined,
          audience: activeSpaceId ? "space" : audience,
          attachments: nextAttachments,
        });
      }
      memorySaved = true;
      if (!activeSpaceId && (security?.hasPin || security?.hasPasskey) && memoryId && Boolean(memory?.isLocked) !== lockMemory) {
        await toggleMemoryLock({ memoryId, isLocked: lockMemory });
      }
      onSaved();
    } catch (caught) {
      const message = friendlyErrorMessage(caught, "Something went wrong.");
      if (message === CONTENT_SAFETY_MESSAGE) notifyModerationToast();
      if (uploadedAttachments.length > 0 && !memorySaved) {
        try {
          await discardUploads({
            keys: uploadedAttachments.map((attachment) => attachment.r2Key),
          });
          setError(message);
        } catch (cleanupError) {
          setError(
            `${message} Some uploaded files could not be removed: ${friendlyErrorMessage(cleanupError, "cleanup failed.")}`
          );
        }
      } else {
        setError(message);
      }
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <DialogHeader className="border-b border-border px-6 py-5">
        <DialogTitle className="text-xl">
          {memory ? "Edit memory" : "Create a memory"}
        </DialogTitle>
        <DialogDescription>
          Save the little details you want to remember.
        </DialogDescription>
      </DialogHeader>
      <form className="space-y-5 px-6 py-5" onSubmit={handleSubmit}>
        <div className="space-y-2">
          <Label htmlFor="memory-title">Title</Label>
          <Input
            id="memory-title"
            required
            maxLength={120}
            placeholder="A day worth remembering"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="memory-date">Date</Label>
            <Input
              id="memory-date"
              required
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="memory-category">Category</Label>
            <Input
              id="memory-category"
              list="memory-category-suggestions"
              required
              maxLength={60}
              placeholder="Type a category or choose a suggestion"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            />
            <datalist id="memory-category-suggestions">
              {categoryOptions.map((item) => <option key={item} value={item} />)}
            </datalist>
            <div className="flex flex-wrap gap-2">
              {categoryOptions.map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={category === item}
                  onClick={() => setCategory(item)}
                  className={`rounded-full border px-3 py-1 text-xs transition ${
                    category === item
                      ? "border-primary bg-primary/10 text-primary"
                      : "border-border bg-muted/40 text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {item}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="memory-description">Your story</Label>
          <Textarea
            id="memory-description"
            maxLength={5000}
            placeholder="What made this moment special?"
            rows={4}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="memory-audience">Who can see this memory?</Label>
          {memory?.spaceId || activeSpaceId ? (
            <div className="rounded-xl border border-border bg-muted/40 px-3 py-2 text-sm">
              Shared with {activeSpaceId ? "your selected space" : "its shared space"}
            </div>
          ) : (
            <select
              id="memory-audience"
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              value={audience}
              onChange={(event) => setAudience(event.target.value as "private" | "friends")}
            >
              <option value="private">Only Me — Private Journal</option>
              <option value="friends">Friends Circle — accepted friends</option>
            </select>
          )}
        </div>
        <div className="space-y-3">
          <Label htmlFor="memory-attachments">Photos and keepsakes</Label>
          <label
            htmlFor="memory-attachments"
            className="flex min-h-24 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-border bg-muted/40 px-4 py-5 text-center text-sm text-muted-foreground transition hover:bg-muted"
          >
            <ImagePlus className="size-5" />
            <span>Add photos, videos, voice notes, or documents</span>
          </label>
          <input
            id="memory-attachments"
            className="sr-only"
            type="file"
            accept="image/*,video/*,audio/*,.pdf,.txt,.doc,.docx"
            capture="environment"
            multiple
            onChange={(event) => {
              const incoming = Array.from(event.target.files ?? []);
              const invalidFile = incoming.find((file) => !validateMediaFile(file).mediaType);
              if (invalidFile) {
                setError(validateMediaFile(invalidFile).message);
                event.target.value = "";
                return;
              }
              if (storageIds.length + attachments.length + filesRef.current.length + incoming.length > 12) {
                setError("A memory can hold up to 12 attachments.");
                event.target.value = "";
                return;
              }
              setError("");
              const addedFiles = incoming.map((file) => ({
                file,
                previewUrl: URL.createObjectURL(file),
              }));
              const nextFiles = [...filesRef.current, ...addedFiles];
              filesRef.current = nextFiles;
              setFiles(nextFiles);
              event.target.value = "";
            }}
          />
          {(storageIds.length > 0 || attachments.length > 0 || files.length > 0) && (
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {attachments.map((attachment) => (
                <div key={attachment.r2Key} className="relative flex min-w-0 items-center gap-2 rounded-xl border border-border bg-card p-2">
                  {attachment.mediaType === "image" ? <ImagePlus className="size-4 shrink-0 text-primary" /> : attachment.mediaType === "video" ? <Video className="size-4 shrink-0 text-primary" /> : attachment.mediaType === "audio" ? <AudioLines className="size-4 shrink-0 text-primary" /> : <FileText className="size-4 shrink-0 text-primary" />}
                  <span className="min-w-0 flex-1 truncate text-xs">{attachment.fileName}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${attachment.fileName}`}
                    onClick={() => setAttachments((current) => current.filter((item) => item.r2Key !== attachment.r2Key))}
                    className="rounded-full bg-foreground p-1 text-background"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              ))}
              {storageIds.map((id) => {
                const imageIndex = memory?.storageIds.indexOf(id) ?? -1;
                const imageUrl = imageIndex >= 0 ? memory?.imageUrls[imageIndex] : null;
                return (
                  <div key={id} className="relative aspect-square">
                    {imageUrl ? (
                      <Image src={imageUrl} alt="Saved memory photo" fill unoptimized sizes="25vw" className="rounded-xl object-cover" />
                    ) : (
                      <div className="h-full w-full rounded-xl bg-muted" />
                    )}
                    <button
                      type="button"
                      aria-label="Remove photo"
                      onClick={() => setStorageIds((current) => current.filter((item) => item !== id))}
                      className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground p-1 text-background"
                    >
                      <X className="size-3" />
                    </button>
                  </div>
                );
              })}
              {files.map(({ file, previewUrl }, index) => {
                const mediaType = getMediaType(file) as MediaType;
                return (
                <div key={`${previewUrl}-${index}`} className="relative flex min-w-0 items-center gap-2 rounded-xl border border-border bg-card p-2">
                  {mediaType === "image" ? (
                    <span className="relative size-12 shrink-0 overflow-hidden rounded-lg">
                      <Image src={previewUrl} alt={`Photo preview ${index + 1}`} fill unoptimized sizes="48px" className="object-cover" />
                    </span>
                  ) : mediaType === "video" ? <Video className="size-5 shrink-0 text-primary" /> : mediaType === "audio" ? <AudioLines className="size-5 shrink-0 text-primary" /> : <FileText className="size-5 shrink-0 text-primary" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs">{file.name}</span>
                    <span className="block text-[10px] text-muted-foreground">{formatFileSize(file.size)}</span>
                  </span>
                  <button
                    type="button"
                    aria-label={`Remove selected photo ${index + 1}`}
                    onClick={() => {
                      URL.revokeObjectURL(files[index].previewUrl);
                      const nextFiles = filesRef.current.filter((_, item) => item !== index);
                      filesRef.current = nextFiles;
                      setFiles(nextFiles);
                    }}
                    className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground p-1 text-background"
                  >
                    <X className="size-3" />
                  </button>
                </div>
              )})}
            </div>
          )}
        </div>
        {!activeSpaceId && (security?.hasPin || security?.hasPasskey) && (
          <label className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-3 text-sm">
            <input
              type="checkbox"
              checked={lockMemory}
              disabled={Boolean(memory?.isLocked)}
              onChange={(event) => setLockMemory(event.target.checked)}
              className="mt-1 accent-primary"
            />
            <span>
              <span className="block font-medium">
                {memory?.isLocked ? "This private memory is locked" : "Lock this private memory"}
              </span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                {memory?.isLocked
                  ? "Open the memory and verify with your passkey or backup code to remove its lock."
                  : "Ask for your in-app backup code or device passkey before showing it."}
              </span>
            </span>
          </label>
        )}
        {!activeSpaceId && !security?.hasPin && !security?.hasPasskey && (
          <button type="button" onClick={() => window.dispatchEvent(new Event("replay:open-settings"))} className="text-left text-xs text-muted-foreground underline underline-offset-4">
            Set up an in-app lock in Account Settings to protect this memory.
          </button>
        )}
        {error && <p role="alert" className="max-w-full break-words text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
        <div className="flex justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="submit" disabled={saving || !title.trim() || !category.trim()}>
            {saving && <LoaderCircle className="size-4 animate-spin" />}
            {memory ? "Save changes" : "Save memory"}
          </Button>
        </div>
      </form>
    </>
  );
}
