"use client";

import { useEffect, useState } from "react";

export function AppToast() {
  const [message, setMessage] = useState("");

  useEffect(() => {
    let timeout: number | undefined;
    const show = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      if (!detail?.message) return;
      setMessage(detail.message);
      window.clearTimeout(timeout);
      timeout = window.setTimeout(() => setMessage(""), 4000);
    };
    window.addEventListener("replay:toast", show);
    return () => {
      window.clearTimeout(timeout);
      window.removeEventListener("replay:toast", show);
    };
  }, []);

  if (!message) return null;
  return (
    <div
      role="status"
      className="fixed inset-x-4 top-4 z-[100] mx-auto max-w-md break-words rounded-2xl border border-border bg-card px-4 py-3 text-sm text-card-foreground shadow-xl"
    >
      {message}
    </div>
  );
}
