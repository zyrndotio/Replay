"use client";

import { api } from "../../../../convex/_generated/api";
import { MemoryCard } from "@/components/memory-card";
import { useSpaceContext } from "@/components/spaces/space-context";
import { useQuery } from "convex/react";
import { ArrowRight, BookHeart, Images, Layers3, Sparkles } from "lucide-react";
import Link from "next/link";

export default function DashboardPage() {
  const { activeSpace, activeSpaceId } = useSpaceContext();
  const stats = useQuery(api.memories.getDashboardStats, {
    spaceId: activeSpaceId ?? undefined,
  });

  if (!stats) {
    return <p className="py-16 text-center text-sm text-muted-foreground">Gathering your memories…</p>;
  }

  const cards = [
    { label: "Total memories", value: stats.totalMemories, icon: Layers3, accent: "bg-primary/15 text-primary" },
    { label: "Favorite moments", value: stats.favoriteCount, icon: BookHeart, accent: "bg-[#f5dddd] text-[#a75d61] dark:bg-[#493337] dark:text-[#f1b6b5]" },
    { label: "Photos saved", value: stats.totalPhotos, icon: Images, accent: "bg-accent text-accent-foreground" },
    { label: "Top category", value: stats.topCategory ?? "—", icon: Sparkles, accent: "bg-[#f4e7c7] text-[#906c2d] dark:bg-[#453d2c] dark:text-[#ebcd8e]" },
  ];

  return (
    <div className="space-y-9">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-medium text-primary">{activeSpace?.name ?? "Your personal time capsule"}</p>
          <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">Good to see you again.</h1>
          <p className="mt-2 text-muted-foreground">{activeSpace ? "Little moments, gathered together." : "A little space for the moments that make a life."}</p>
        </div>
        <Link href="/timeline" className="inline-flex items-center gap-2 text-sm font-medium text-primary hover:underline">
          Explore your timeline <ArrowRight className="size-4" />
        </Link>
      </header>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {cards.map(({ label, value, icon: Icon, accent }) => (
          <div key={label} className="rounded-3xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className={`mb-5 flex size-10 items-center justify-center rounded-xl ${accent}`}><Icon className="size-5" /></div>
            <p className="text-2xl font-semibold tracking-tight">{value}</p>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">{label}</p>
          </div>
        ))}
      </section>

      <section>
        <div className="mb-5 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-xl font-semibold">Recently remembered</h2>
            <p className="mt-1 text-sm text-muted-foreground">Your latest moments, all in one place.</p>
          </div>
          {stats.recentMemories.length > 0 && (
            <Link href="/timeline" className="hidden items-center rounded-full border border-border px-3 py-1.5 text-sm font-medium transition hover:bg-muted sm:inline-flex">
              View all
            </Link>
          )}
        </div>
        {stats.recentMemories.length ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {stats.recentMemories.map((memory) => <MemoryCard key={memory._id} memory={memory} />)}
          </div>
        ) : (
          <div className="rounded-3xl border border-dashed border-border bg-card/60 px-6 py-14 text-center">
            <div className="mx-auto flex size-12 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Sparkles className="size-6" /></div>
            <h3 className="mt-4 text-lg font-semibold">Your story starts here</h3>
            <p className="mx-auto mt-2 max-w-sm text-sm text-muted-foreground">Save a favorite day, a funny moment, or a photo you never want to lose.</p>
          </div>
        )}
      </section>
    </div>
  );
}
