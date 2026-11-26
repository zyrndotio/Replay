"use client";

import { useEffect, useState } from "react";
import { CONTENT_SAFETY_MESSAGE } from "@/lib/moderation";

export function ModerationToast() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let timeout: number | undefined;
    const show = () => {
      setVisible(true);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setVisible(false), 4500);
    };
    window.addEventListener("replay:moderation-toast", show);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("replay:moderation-toast", show);
    };
  }, []);

  if (!visible) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 top-4 z-[100] mx-auto max-w-md rounded-2xl border border-border bg-card px-4 py-3 text-sm text-card-foreground shadow-xl"
    >
      {CONTENT_SAFETY_MESSAGE}
    </div>
  );
}
