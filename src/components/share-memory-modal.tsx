"use client";

import Image from "next/image";
import { api } from "../../convex/_generated/api";
import type { Memory } from "@/lib/memory-types";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatMemoryDate } from "@/lib/format-date";
import { friendlyErrorMessage } from "@/lib/friendly-error";
import { useMutation } from "convex/react";
import { Check, Copy, Download, Link2, Mail, MessageCircle, Share2, Smartphone } from "lucide-react";
import { toPng } from "html-to-image";
import { useRef, useState } from "react";

export function ShareMemoryModal({
  memory,
  open,
  onOpenChange,
}: {
  memory: Memory;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const setPublicSharing = useMutation(api.memories.setPublicSharing);
  const cardRef = useRef<HTMLDivElement>(null);
  const [tokenOverride, setTokenOverride] = useState<{ memoryId: string; token: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const token =
    tokenOverride?.memoryId === memory._id
      ? tokenOverride.token
      : memory.shareToken ?? "";
  const enabled = Boolean(token);
  const sharePath = token ? `/share/${token}` : "";
  const getAbsoluteShareUrl = () =>
    new URL(sharePath, window.location.origin).toString();

  async function toggleSharing(nextEnabled: boolean) {
    setBusy(true);
    setError("");
    setFeedback("");
    try {
      const token = await setPublicSharing({ id: memory._id, enabled: nextEnabled });
      setTokenOverride({ memoryId: memory._id, token: token ?? "" });
      setFeedback(nextEnabled ? "Your link is ready to share." : "Public link turned off.");
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not update sharing."));
    } finally {
      setBusy(false);
    }
  }

  async function copyLink() {
    if (!sharePath) return;
    try {
      await navigator.clipboard.writeText(getAbsoluteShareUrl());
      setFeedback("Link copied to your clipboard.");
      setError("");
    } catch {
      setError("Could not copy the link. Select it and copy it manually.");
    }
  }

  async function nativeShare() {
    if (!sharePath) return;
    if (!navigator.share) {
      setError("Your browser does not support the native share sheet.");
      return;
    }
    try {
      await navigator.share({
        title: memory.title,
        text: memory.description || "A little memory from Replay.",
        url: getAbsoluteShareUrl(),
      });
    } catch (caught) {
      if (caught instanceof Error && caught.name !== "AbortError") {
        setError("Could not open the share sheet.");
      }
    }
  }

  async function downloadCard() {
    if (!cardRef.current) return;
    setError("");
    try {
      const dataUrl = await toPng(cardRef.current, {
        cacheBust: true,
        pixelRatio: 2,
        backgroundColor: "#fffaf3",
      });
      const link = document.createElement("a");
      link.download = `${memory.title.trim().replace(/[^a-z0-9]+/gi, "-").toLowerCase() || "replay-memory"}.png`;
      link.href = dataUrl;
      link.click();
      setFeedback("Polaroid card downloaded.");
    } catch {
      setError("Could not export this card. Try again or save the photo directly.");
    }
  }

  const imageUrl = memory.imageUrls.find(Boolean) ?? "";
  const destinations = [
    { label: "Text / SMS", icon: Smartphone },
    { label: "WhatsApp", icon: MessageCircle },
    { label: "Email", icon: Mail },
    { label: "X", icon: Share2 },
    { label: "Facebook", icon: Share2 },
    { label: "Pinterest", icon: Share2 },
  ];

  function shareTo(destination: string) {
    const url = encodeURIComponent(getAbsoluteShareUrl());
    const text = encodeURIComponent(`${memory.title} — ${memory.description}`);
    const title = encodeURIComponent(memory.title);
    const links: Record<string, string> = {
      "Text / SMS": `sms:?body=${text}%20${url}`,
      WhatsApp: `https://wa.me/?text=${text}%20${url}`,
      Email: `mailto:?subject=${title}&body=${text}%0A${url}`,
      X: `https://twitter.com/intent/tweet?text=${text}&url=${url}`,
      Facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      Pinterest: `https://www.pinterest.com/pin/create/button/?url=${url}&media=${encodeURIComponent(imageUrl)}&description=${text}`,
    };
    const target = links[destination];
    if (!target) return;
    if (destination === "Text / SMS" || destination === "Email") {
      window.open(target, "_self");
    } else {
      window.open(target, "_blank", "noopener,noreferrer");
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] w-[95vw] max-w-4xl overflow-y-auto rounded-3xl p-6 sm:max-w-[820px] md:p-8">
        <DialogHeader>
          <DialogTitle>Share a little moment</DialogTitle>
          <DialogDescription>Make a read-only link for this memory, then share it wherever you like.</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 items-start gap-8 md:grid-cols-12">
          <div className="min-w-0 space-y-5 md:col-span-7">
            <label className="flex items-start gap-3 rounded-2xl border border-border bg-muted/40 p-4">
              <input type="checkbox" checked={enabled} disabled={busy} onChange={(event) => void toggleSharing(event.target.checked)} className="mt-1 accent-primary" />
              <span>
                <span className="block font-medium">Public read-only link</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">Anyone with this link can view the memory until you turn sharing off. Locked and shared-space memories can’t be published.</span>
              </span>
            </label>
            {sharePath && (
              <>
                <div className="flex min-w-0 gap-2">
                  <input aria-label="Public memory link" readOnly value={sharePath} className="min-w-0 flex-1 truncate rounded-xl border border-input bg-background px-3 text-xs" />
                  <Button type="button" variant="outline" onClick={copyLink}><Copy className="size-4" /> Copy</Button>
                </div>
                <Button type="button" className="w-full" onClick={nativeShare}><Share2 className="size-4" /> Share from your device</Button>
                <div className="grid grid-cols-3 gap-2.5">
                  {destinations.map(({ label, icon: Icon }) => (
                    <a key={label} href={sharePath} onClick={(event) => {
                      event.preventDefault();
                      shareTo(label);
                    }} className="inline-flex min-h-10 min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-border px-2 text-xs font-medium transition hover:bg-muted sm:gap-2 sm:px-3">
                      <Icon className="size-4" /> {label}
                    </a>
                  ))}
                </div>
              </>
            )}
            {feedback && <p role="status" className="flex items-center gap-2 text-sm text-emerald-700"><Check className="size-4" /> {feedback}</p>}
            {error && <p role="alert" className="max-w-full break-words text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
          </div>
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl bg-muted/30 p-6 md:col-span-5">
            <div ref={cardRef} className="w-full max-w-[260px] rotate-1 rounded-lg bg-[#fffaf3] p-3 pb-7 text-[#3d342e] shadow-[0_12px_30px_rgba(74,49,38,0.18)]">
              {imageUrl ? (
                <div className="relative aspect-square w-full">
                  <Image src={imageUrl} alt="" fill unoptimized sizes="260px" crossOrigin="anonymous" className="object-cover" />
                </div>
              ) : (
                <div className="flex aspect-square items-center justify-center bg-[#fcd5ce] text-4xl">♡</div>
              )}
              <p className="mt-3 truncate text-center font-heading text-lg font-semibold">{memory.title}</p>
              <p className="mt-1 text-center font-handwriting text-xl">{formatMemoryDate(memory.date)}</p>
            </div>
            <Button type="button" variant="outline" className="w-full max-w-[260px]" onClick={downloadCard}><Download className="size-4" /> Download Polaroid card</Button>
            <p className="flex items-center justify-center gap-1 text-center text-[11px] text-muted-foreground"><Link2 className="size-3" /> Great for Stories, chats, and family emails</p>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
