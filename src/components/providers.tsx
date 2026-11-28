"use client";

import { ConvexProvider } from "convex/react";
import { ThemeProvider } from "next-themes";
import { convex } from "@/lib/convex-client";

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <ConvexProvider client={convex}>{children}</ConvexProvider>
    </ThemeProvider>
  );
}
