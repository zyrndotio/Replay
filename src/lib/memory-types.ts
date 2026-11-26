import type { Doc } from "../../convex/_generated/dataModel";

export type Memory = Doc<"memories"> & {
  imageUrls: (string | null)[];
};
