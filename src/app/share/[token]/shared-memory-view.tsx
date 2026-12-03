"use client";

import Image from "next/image";
import { api } from "../../../../convex/_generated/api";
import { Badge } from "@/components/ui/badge";
import { ReplayLogo } from "@/components/brand/replay-logo";
import { MemoryAttachmentView } from "@/components/memory-attachment";
import { useQuery } from "convex/react";
import { Heart } from "lucide-react";
import Link from "next/link";

export function SharedMemoryView({ token }: { token: string }) {
  const memory = useQuery(api.memories.getSharedMemory, { token });

  if (memory === undefined) {
    return <main className="grid min-h-screen place-items-center px-5 text-sm text-muted-foreground">Opening this little memory…</main>;
  }
  if (!memory) {
    return (
      <main className="grid min-h-screen place-items-center px-5">
        <div className="max-w-md rounded-3xl border border-border bg-card p-8 text-center shadow-xl">
          <Heart className="mx-auto size-8 text-primary" />
          <h1 className="mt-4 font-heading text-2xl font-semibold">This memory is private now</h1>
          <p className="mt-2 text-sm text-muted-foreground">Its owner may have turned off sharing or removed the link.</p>
          <Link href="/" aria-label="Meet Replay" className="mt-5 inline-flex items-center gap-2 text-sm font-medium text-primary"><ReplayLogo iconOnly className="size-7" /> Meet Replay</Link>
        </div>
      </main>
    );
  }

  return (
    <main className="grid min-h-screen place-items-center bg-background px-4 py-10">
      <article className="w-full max-w-xl rotate-[0.3deg] rounded-lg bg-white p-3 pb-10 text-[#3d342e] shadow-[0_20px_60px_rgba(74,49,38,0.2)] sm:p-5 sm:pb-12">
        {memory.imageUrls.filter(Boolean).length ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {memory.imageUrls.filter((url): url is string => Boolean(url)).map((url, index) => (
              <div key={`${url}-${index}`} className="relative aspect-[4/3] overflow-hidden rounded-sm">
                <Image src={url} alt={`${memory.title} photo ${index + 1}`} fill unoptimized sizes="(max-width: 640px) 100vw, 50vw" className="object-cover" />
              </div>
            ))}
          </div>
        ) : !memory.attachments?.length ? (
          <div className="grid aspect-[4/3] place-items-center rounded-sm bg-[#fcd5ce] text-6xl text-[#855b55]">♡</div>
        ) : null}
        {memory.attachments?.map((attachment) => (
          <div key={attachment.r2Key} className="mt-2">
            <MemoryAttachmentView attachment={attachment} shareToken={token} />
          </div>
        ))}
        <div className="px-3 pt-5 text-center">
          <Badge variant="secondary">{memory.category}</Badge>
          <h1 className="mt-3 font-heading text-3xl font-semibold">{memory.title}</h1>
          <p className="mt-1 font-handwriting text-2xl">{new Intl.DateTimeFormat("en", { month: "long", day: "numeric", year: "numeric" }).format(new Date(memory.date))}</p>
          {memory.description && <p className="mx-auto mt-4 max-w-prose whitespace-pre-wrap text-sm leading-7 text-[#594c45]">{memory.description}</p>}
          <Link href="/" aria-label="Replay home" className="mx-auto mt-6 flex w-fit flex-col items-center gap-2">
            <ReplayLogo className="h-9 w-auto" />
            <span className="text-xs text-[#8b7b71]">A little memory shared with Replay ♡</span>
          </Link>
        </div>
      </article>
    </main>
  );
}
