"use client";

import { api } from "../../../../convex/_generated/api";
import { MemoryCard } from "@/components/memory-card";
import { SearchAndFilterBar } from "@/components/search-and-filter-bar";
import { useSpaceContext } from "@/components/spaces/space-context";
import type { Memory } from "@/lib/memory-types";
import { useQuery } from "convex/react";
import { useState } from "react";

export default function TimelinePage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const { activeSpaceId } = useSpaceContext();
  const memories = useQuery(api.memories.getMemories, {
    search: search || undefined,
    category: category || undefined,
    spaceId: activeSpaceId ?? undefined,
  });

  const groups = new Map<string, Memory[]>();
  for (const memory of memories ?? []) {
    const key = new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(new Date(memory.date));
    groups.set(key, [...(groups.get(key) ?? []), memory]);
  }

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-primary">The story so far</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Your timeline</h1>
        <p className="mt-2 text-muted-foreground">Every moment, exactly where it belongs.</p>
      </header>
      <SearchAndFilterBar
        search={search}
        category={category}
        onSearchChange={setSearch}
        onCategoryChange={setCategory}
      />
      {memories === undefined ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading your timeline…</p>
      ) : memories.length ? (
        <div className="space-y-10">
          {[...groups.entries()].map(([month, items]) => (
            <section key={month}>
              <div className="mb-4 flex items-center gap-3 pl-2">
                <h2 className="font-heading text-lg font-semibold">{month}</h2>
                <span className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">{items.length} {items.length === 1 ? "memory" : "memories"}</span>
              </div>
              <div className="ml-3 space-y-5 border-l border-border pl-6 sm:ml-4 sm:pl-8">
                {items.map((memory) => (
                  <div
                    key={memory._id}
                    className="relative before:absolute before:-left-[2rem] before:top-5 before:size-3 before:rounded-full before:border-[3px] before:border-background before:bg-primary sm:before:-left-[2.5rem]"
                  >
                    <div className="max-w-3xl">
                      <MemoryCard memory={memory} />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-border px-6 py-16 text-center text-muted-foreground">
          No memories match those filters yet.
        </div>
      )}
    </div>
  );
}
