"use client";

import { useEffect, useState } from "react";

type Toast = {
  message: string;
  actionLabel?: string;
  copyText?: string;
};

export function AppToast() {
  const [toast, setToast] = useState<Toast | null>(null);

  useEffect(() => {
    let timeout: number | undefined;
    const show = (event: Event) => {
      const detail = (event as CustomEvent<Toast>).detail;
      if (!detail?.message) return;
      setToast(detail);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setToast(null), 6000);
    };
    window.addEventListener("replay:toast", show);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("replay:toast", show);
    };
  }, []);

  async function copyInviteCode() {
    if (!toast?.copyText) return;
    try {
      await navigator.clipboard.writeText(toast.copyText);
      setToast({ message: "Invite code copied." });
    } catch {
      setToast({ message: "Could not copy the invite code. Please copy it manually." });
    }
  }

  if (!toast) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 top-4 z-[100] mx-auto flex max-w-md items-center justify-between gap-4 break-words rounded-2xl border border-border bg-card px-4 py-3 text-sm text-card-foreground shadow-xl"
    >
      <span>{toast.message}</span>
      {toast.actionLabel && toast.copyText && (
        <button
          type="button"
          onClick={() => void copyInviteCode()}
          className="shrink-0 rounded-full bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground transition hover:bg-primary/90"
        >
          {toast.actionLabel}
        </button>
      )}
    </div>
  );
}
