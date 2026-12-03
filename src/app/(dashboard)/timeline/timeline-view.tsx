"use client";

import { api } from "../../../../convex/_generated/api";
import { MemoryCard } from "@/components/memory-card";
import { SearchAndFilterBar } from "@/components/search-and-filter-bar";
import { useSpaceContext } from "@/components/spaces/space-context";
import { getLocalDayRange } from "@/lib/format-date";
import type { Memory } from "@/lib/memory-types";
import { useQuery } from "convex/react";
import { CalendarDays } from "lucide-react";
import { useState } from "react";

export default function TimelinePage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState("");
  const { activeSpaceId } = useSpaceContext();
  const memories = useQuery(api.memories.getMemories, {
    search: search || undefined,
    category: category || undefined,
    spaceId: activeSpaceId ?? undefined,
    ...getLocalDayRange(date),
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
        date={date}
        onSearchChange={setSearch}
        onCategoryChange={setCategory}
        onDateChange={setDate}
      />
      {memories === undefined ? (
        <p className="py-12 text-center text-sm text-muted-foreground">Loading your timeline…</p>
      ) : memories.length ? (
        <div className="space-y-10">
          {[...groups.entries()].map(([month, items]) => (
            <section key={month}>
              <div className="sticky top-[calc(4.5rem+env(safe-area-inset-top))] z-10 mb-4 flex items-center gap-3 rounded-xl bg-background/90 px-2 py-2 backdrop-blur md:top-4">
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
        <div className="rounded-3xl border border-dashed border-border bg-card/50 px-6 py-16 text-center">
          <CalendarDays className="mx-auto size-9 text-primary/70" />
          <h2 className="mt-4 font-heading text-lg font-semibold">
            {search || category || date ? "No moments match those filters" : "Your timeline is waiting"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {search || category || date
              ? "Try another title, date, or category."
              : "Save a memory and watch your story take shape."}
          </p>
        </div>
      )}
    </div>
  );
}
