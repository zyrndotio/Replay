"use client";

import { api } from "../../../../convex/_generated/api";
import { MemoryCard } from "@/components/memory-card";
import { SearchAndFilterBar } from "@/components/search-and-filter-bar";
import { useSpaceContext } from "@/components/spaces/space-context";
import { getLocalDayRange } from "@/lib/format-date";
import { useQuery } from "convex/react";
import { Heart } from "lucide-react";
import { useState } from "react";

export default function FavoritesPage() {
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState("");
  const { activeSpaceId } = useSpaceContext();
  const memories = useQuery(api.memories.getMemories, {
    search: search || undefined,
    category: category || undefined,
    onlyFavorites: true,
    spaceId: activeSpaceId ?? undefined,
    ...getLocalDayRange(date),
  });

  return (
    <div className="space-y-7">
      <header>
        <p className="text-sm font-medium text-rose-500">The ones closest to your heart</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight sm:text-4xl">Favorite moments</h1>
        <p className="mt-2 text-muted-foreground">Keep your most-loved memories close.</p>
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
        <p className="py-12 text-center text-sm text-muted-foreground">Finding your favorites…</p>
      ) : memories.length ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {memories.map((memory) => <MemoryCard key={memory._id} memory={memory} />)}
        </div>
      ) : (
        <div className="rounded-3xl border border-dashed border-border px-6 py-16 text-center">
          <Heart className="mx-auto size-8 text-rose-400" />
          <h2 className="mt-4 font-semibold">No favorites just yet</h2>
          <p className="mt-2 text-sm text-muted-foreground">Tap the heart on a memory to save it here.</p>
        </div>
      )}
    </div>
  );
}
