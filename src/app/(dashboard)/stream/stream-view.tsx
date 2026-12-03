"use client";

import { api } from "../../../../convex/_generated/api";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { MemoryCard } from "@/components/memory-card";
import { Button } from "@/components/ui/button";
import { useSpaceContext } from "@/components/spaces/space-context";
import { useQuery } from "convex/react";
import { Heart, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";

export default function StreamView() {
  const router = useRouter();
  const { activeSpace, activeSpaceId } = useSpaceContext();
  const posts = useQuery(api.friends.getStream, {
    spaceId: activeSpaceId ?? undefined,
  });

  return (
    <div className="space-y-8">
      <header className="mx-auto max-w-2xl">
        <p className="text-sm font-medium text-primary">A slower kind of feed</p>
        <h1 className="mt-2 font-heading text-3xl font-semibold tracking-tight sm:text-4xl">
          Memory Stream
        </h1>
        <p className="mt-2 text-muted-foreground">
          Shared moments from your Friends Circle{activeSpace ? ` and ${activeSpace.name}` : ""}, in chronological order.
        </p>
      </header>
      <section aria-label="Memory stream" className="mx-auto max-w-2xl space-y-6">
        {posts === undefined ? (
          <p className="rounded-3xl border border-dashed border-border px-6 py-12 text-center text-sm text-muted-foreground">
            Gathering your shared moments…
          </p>
        ) : posts.length ? (
          posts.map((post) => (
            <article key={post.memory._id} className="space-y-3">
              <div className="flex items-center gap-3 px-1">
                <Avatar>
                  <AvatarFallback>{post.authorName.slice(0, 1).toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{post.authorName}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Intl.DateTimeFormat("en", {
                      month: "long",
                      day: "numeric",
                      year: "numeric",
                    }).format(new Date(post.memory.date))}
                  </p>
                </div>
                {post.memory.spaceId && (
                  <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-accent px-3 py-1 text-xs text-accent-foreground">
                    <UsersRound className="size-3.5" />
                    {activeSpace?.name ?? "Shared space"}
                  </span>
                )}
              </div>
              <MemoryCard memory={post.memory} />
            </article>
          ))
        ) : (
          <div className="rounded-3xl border border-dashed border-border bg-card/60 px-6 py-12 text-center">
            <Heart className="mx-auto size-8 text-primary/70" />
            <h2 className="mt-4 font-heading text-xl font-semibold">Your stream is taking its time</h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted-foreground">
              Add friends with their Friend Code in your Profile settings, then choose Friends Circle when saving a memory.
            </p>
            <Button className="mt-5" variant="outline" onClick={() => router.push("/dashboard")}>
              Back to your journal
            </Button>
          </div>
        )}
      </section>
    </div>
  );
}
