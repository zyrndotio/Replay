export const MEMORY_CATEGORIES = [
  "Vacations",
  "Birthdays",
  "Family",
  "Friends",
  "Milestones",
] as const;

export type MemoryCategory = (typeof MEMORY_CATEGORIES)[number];
