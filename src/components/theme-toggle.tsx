"use client";

import { useTheme } from "next-themes";
import { SunMoon } from "lucide-react";

export function ThemeToggle() {
  const { resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
      className="flex h-10 w-full items-center gap-3 rounded-xl px-3 text-sm text-muted-foreground transition hover:bg-muted hover:text-foreground"
      aria-label="Toggle light and dark mode"
    >
      <SunMoon className="size-4" />
      <span>Toggle appearance</span>
    </button>
  );
}
