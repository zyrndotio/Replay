"use client";

import Image from "next/image";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from "lucide-react";
import { useEffect, useRef, useState } from "react";

export type LightboxPhoto = {
  src: string;
  alt: string;
  caption: string;
};

export function PhotoLightbox({
  open,
  photos,
  index,
  onIndexChange,
  onOpenChange,
}: {
  open: boolean;
  photos: LightboxPhoto[];
  index: number;
  onIndexChange: (index: number) => void;
  onOpenChange: (open: boolean) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const touchStartX = useRef<number | null>(null);
  const photo = photos[index];

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft" && photos.length > 1) {
        event.preventDefault();
        onIndexChange((index - 1 + photos.length) % photos.length);
      } else if (event.key === "ArrowRight" && photos.length > 1) {
        event.preventDefault();
        onIndexChange((index + 1) % photos.length);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [index, onIndexChange, open, photos.length]);

  if (!photo) return null;

  function showPrevious() {
    onIndexChange((index - 1 + photos.length) % photos.length);
    setZoomed(false);
  }

  function showNext() {
    onIndexChange((index + 1) % photos.length);
    setZoomed(false);
  }

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen) setZoomed(false);
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        showCloseButton={false}
        className="!fixed !inset-0 !left-0 !top-0 !z-[60] !h-[100dvh] !w-screen !max-w-none !translate-x-0 !translate-y-0 gap-0 overflow-hidden rounded-none border-0 bg-black p-0 text-white shadow-none"
      >
        <DialogHeader className="sr-only">
          <DialogTitle>Photo viewer</DialogTitle>
          <DialogDescription>{photo.caption}</DialogDescription>
        </DialogHeader>
        <div
          className="relative flex h-full w-full flex-col items-center justify-center px-2 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-[calc(4rem+env(safe-area-inset-top))] sm:px-12"
          onTouchStart={(event) => {
            touchStartX.current = event.touches[0]?.clientX ?? null;
          }}
          onTouchEnd={(event) => {
            if (touchStartX.current === null) return;
            const distance = event.changedTouches[0].clientX - touchStartX.current;
            touchStartX.current = null;
            if (Math.abs(distance) < 48 || photos.length < 2) return;
            if (distance > 0) showPrevious();
            else showNext();
          }}
        >
          <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-3 pt-[calc(0.75rem+env(safe-area-inset-top))]">
            <p className="rounded-full bg-white/10 px-3 py-2 text-sm text-white/80">
              {index + 1} of {photos.length}
            </p>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label={zoomed ? "Zoom out" : "Zoom in"}
                onClick={() => setZoomed((current) => !current)}
                className="size-11 rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                {zoomed ? <ZoomOut /> : <ZoomIn />}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label="Close photo viewer"
                onClick={() => changeOpen(false)}
                className="size-11 rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white"
              >
                <span aria-hidden="true" className="text-2xl leading-none">×</span>
              </Button>
            </div>
          </div>
          {photos.length > 1 && (
            <>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label="Previous photo"
                onClick={showPrevious}
                className="absolute left-2 top-1/2 z-10 size-11 -translate-y-1/2 rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white sm:left-4"
              >
                <ChevronLeft />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon-lg"
                aria-label="Next photo"
                onClick={showNext}
                className="absolute right-2 top-1/2 z-10 size-11 -translate-y-1/2 rounded-full bg-white/10 text-white hover:bg-white/20 hover:text-white sm:right-4"
              >
                <ChevronRight />
              </Button>
            </>
          )}
          <div className="relative flex min-h-0 w-full flex-1 items-center justify-center overflow-hidden">
            <Image
              key={photo.src}
              src={photo.src}
              alt={photo.alt}
              fill
              unoptimized
              sizes="100vw"
              className={`object-contain transition-transform duration-300 ${zoomed ? "scale-150" : "scale-100"}`}
            />
          </div>
          <p className="absolute inset-x-4 bottom-[calc(1rem+env(safe-area-inset-bottom))] z-10 text-center text-sm text-white/85">
            {photo.caption}
          </p>
        </div>
      </DialogContent>
    </Dialog>
  );
}
