"use client";

import { Search } from "lucide-react";
import { MEMORY_CATEGORIES } from "@/lib/categories";
import { api } from "../../convex/_generated/api";
import { useSpaceContext } from "@/components/spaces/space-context";
import { useConvexAuth, useQuery } from "convex/react";

type SearchAndFilterBarProps = {
  search: string;
  category: string;
  date: string;
  onSearchChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onDateChange: (value: string) => void;
};

export function SearchAndFilterBar({
  search,
  category,
  date,
  onSearchChange,
  onCategoryChange,
  onDateChange,
}: SearchAndFilterBarProps) {
  const { activeSpaceId } = useSpaceContext();
  const { isAuthenticated } = useConvexAuth();
  const userCategories = useQuery(
    api.memories.getUserCategories,
    isAuthenticated ? { spaceId: activeSpaceId ?? undefined } : "skip"
  );
  const categories = [...new Set([...MEMORY_CATEGORIES, ...(userCategories ?? [])])];

  return (
    <div className="space-y-4">
      <label className="flex h-11 items-center gap-3 rounded-2xl border border-border bg-card/80 px-4 text-muted-foreground shadow-sm focus-within:ring-2 focus-within:ring-ring/40">
        <Search className="size-4 shrink-0" />
        <span className="sr-only">Search memories by title</span>
        <input
          type="search"
          data-replay-search
          aria-keyshortcuts="Control+K Meta+K"
          value={search}
          onChange={(event) => onSearchChange(event.target.value)}
          placeholder="Search memories…"
          className="h-full min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
        />
      </label>
      <label className="flex h-11 max-w-xs items-center gap-3 rounded-2xl border border-border bg-card/80 px-4 text-sm text-muted-foreground shadow-sm focus-within:ring-2 focus-within:ring-ring/40">
        <span className="shrink-0">On date</span>
        <input
          type="date"
          value={date}
          onChange={(event) => onDateChange(event.target.value)}
          className="min-w-0 flex-1 bg-transparent text-foreground outline-none"
        />
      </label>
      <div className="-mx-1 overflow-x-auto px-1 pb-1">
        <div className="flex w-max gap-2">
          {["All", ...categories].map((item) => {
            const value = item === "All" ? "" : item;
            const selected = category === value;
            return (
              <button
                key={item}
                type="button"
                onClick={() => onCategoryChange(value)}
                aria-pressed={selected}
                className={`rounded-full border px-4 py-2 text-sm transition ${
                  selected
                    ? "border-primary bg-primary text-primary-foreground shadow-sm"
                    : "border-border bg-card/80 text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                {item}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
