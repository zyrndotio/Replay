import { ConvexReactClient } from "convex/react";

// Vercel injects the real URL at deployment time. A harmless placeholder keeps
// static error pages buildable when that environment variable is not available
// during a local audit or preview build.
const convexUrl =
  process.env.NEXT_PUBLIC_CONVEX_URL ?? "https://placeholder.convex.cloud";

export const convex = new ConvexReactClient(convexUrl);
