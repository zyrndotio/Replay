"use client";

import Image from "next/image";
import { api } from "../../../../convex/_generated/api";
import { PhotoLightbox } from "@/components/photo-lightbox";
import type { LightboxPhoto } from "@/components/photo-lightbox";
import { useSpaceContext } from "@/components/spaces/space-context";
import { useQuery } from "convex/react";
import { Images } from "lucide-react";
import { useState } from "react";

export default function GalleryPage() {
  const { activeSpaceId } = useSpaceContext();
  const memories = useQuery(api.memories.getMemories, {
    spaceId: activeSpaceId ?? undefined,
  });
  const [lightboxIndex, setLightboxIndex] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const photos: LightboxPhoto[] = (memories ?? []).flatMap((memory) =>
    memory.imageUrls.flatMap((url, index) =>
      url
        ? [{
            src: url,
            alt: `${memory.title} photo ${index + 1}`,
            caption: `${memory.title} · ${new Intl.DateTimeFormat("en", {
              month: "long",
              day: "numeric",
              year: "numeric",
            }).format(new Date(memory.date))}`,
          }]
        : []
    )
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
          {photos.map((photo, index) => (
            <button
              key={`${photo.src}-${index}`}
              type="button"
              onClick={() => {
                setLightboxIndex(index);
                setLightboxOpen(true);
              }}
              className="group relative aspect-square overflow-hidden rounded-3xl bg-muted text-left shadow-sm transition duration-300 hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-2 focus-visible:outline-ring"
              aria-label={`View photo ${index + 1} of ${photos.length} full screen: ${photo.caption}`}
            >
              <Image
                src={photo.src}
                alt={photo.alt}
                fill
                unoptimized
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 20vw"
                className="object-cover transition duration-500 group-hover:scale-105"
              />
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 to-transparent p-3 pt-10 text-left text-xs font-medium text-white opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                {photo.caption}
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
      <PhotoLightbox
        open={lightboxOpen}
        photos={photos}
        index={lightboxIndex}
        onIndexChange={setLightboxIndex}
        onOpenChange={setLightboxOpen}
      />
    </div>
  );
}
