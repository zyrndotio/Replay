"use client";

import { api } from "../../../../convex/_generated/api";
import { MemoryDetailsDialog } from "@/components/memory-card";
import { useSpaceContext } from "@/components/spaces/space-context";
import type { Memory } from "@/lib/memory-types";
import { useQuery } from "convex/react";
import { Images } from "lucide-react";
import { useState } from "react";

type GalleryPhoto = { url: string; memory: Memory; index: number };

export default function GalleryPage() {
  const { activeSpaceId } = useSpaceContext();
  const memories = useQuery(api.memories.getMemories, {
    spaceId: activeSpaceId ?? undefined,
  });
  const [selectedMemoryId, setSelectedMemoryId] = useState<Memory["_id"] | null>(null);
  const selectedMemory =
    memories?.find((memory) => memory._id === selectedMemoryId) ?? null;
  const photos: GalleryPhoto[] = (memories ?? []).flatMap((memory) =>
    memory.imageUrls.flatMap((url, index) => url ? [{ url, memory, index }] : [])
  );

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">Snapshots of your life</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Photo gallery</h1>
        <p className="mt-2 text-muted-foreground">A visual collection of every photo you’ve saved.</p>
      </header>
      {memories === undefined ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading your photos…</p>
      ) : photos.length ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5">
          {photos.map(({ url, memory, index }) => (
            <button
              key={`${memory._id}-${index}`}
              type="button"
              onClick={() => setSelectedMemoryId(memory._id)}
              className="group relative aspect-square overflow-hidden rounded-3xl bg-muted text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              aria-label={`View ${memory.title}`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`${memory.title} photo ${index + 1}`} className="h-full w-full object-cover transition duration-500 group-hover:scale-105" />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-10 text-xs font-medium text-white opacity-0 transition group-hover:opacity-100">
                {memory.title}
              </span>
            </button>
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-border px-6 py-16 text-center">
          <Images className="mx-auto size-8 text-muted-foreground" />
          <h2 className="mt-4 font-semibold">Your photos will live here</h2>
          <p className="mt-2 text-sm text-muted-foreground">Add photos to a memory to start your gallery.</p>
        </div>
      )}
      <MemoryDetailsDialog
        memory={selectedMemory}
        open={selectedMemory !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedMemoryId(null);
        }}
      />
    </div>
  );
}
