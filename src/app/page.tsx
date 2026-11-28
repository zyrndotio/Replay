import { LoginLink, RegisterLink, getKindeServerSession } from "@kinde-oss/kinde-auth-nextjs/server";
import { ArrowRight, BookHeart, Images } from "lucide-react";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ReplayLogo } from "@/components/brand/replay-logo";

export default function Home() {
  return (
    <Suspense fallback={<main className="min-h-screen bg-background" />}>
      <HomeContent />
    </Suspense>
  );
}

async function HomeContent() {
  await connection();
  const { isAuthenticated } = getKindeServerSession();
  const authenticated = await isAuthenticated();

  return (
    <main className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      <div aria-hidden className="pointer-events-none absolute -right-36 -top-40 size-[34rem] rounded-full bg-primary/10 blur-3xl" />
      <header className="relative z-10 mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <Link href="/" aria-label="Replay home" className="flex items-center">
          <ReplayLogo className="h-12 w-auto" />
        </Link>
        <div className="flex items-center gap-3">
          {authenticated ? (
            <Link href="/dashboard" className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90">
              Open your journal <ArrowRight className="size-4" />
            </Link>
          ) : (
            <>
              <LoginLink className="rounded-full px-4 py-2 text-sm font-medium text-muted-foreground hover:text-foreground" postLoginRedirectURL="/dashboard">
                Sign in
              </LoginLink>
              <RegisterLink className="rounded-full bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground transition hover:opacity-90">
                Get started
              </RegisterLink>
            </>
          )}
        </div>
      </header>

      <section className="relative mx-auto grid w-full max-w-7xl flex-1 items-center gap-14 px-5 py-16 sm:px-8 lg:grid-cols-[1.05fr_0.95fr] lg:py-24">
        <div className="max-w-2xl">
          <div className="inline-flex items-center gap-2 rounded-full border border-border bg-card/80 px-3 py-1.5 text-xs font-medium text-muted-foreground shadow-sm">
            <span className="size-1.5 rounded-full bg-emerald-500" /> A quieter place for your memories
          </div>
          <h1 className="mt-7 text-5xl font-semibold leading-[1.05] tracking-tight sm:text-6xl lg:text-7xl">
            Keep the moments that make <span className="text-primary">you, you.</span>
          </h1>
          <p className="mt-6 max-w-xl text-lg leading-8 text-muted-foreground">
            Replay is your personal journal for the little things, big milestones, and favorite days you never want to forget.
          </p>
          <div className="mt-9 flex flex-wrap gap-3">
            {authenticated ? (
              <Link href="/dashboard" className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-90">
                Go to my memories <ArrowRight className="size-4" />
              </Link>
            ) : (
              <>
                <RegisterLink className="inline-flex h-12 items-center gap-2 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground transition hover:opacity-90">
                  Start your journal <ArrowRight className="size-4" />
                </RegisterLink>
                <LoginLink className="inline-flex h-12 items-center rounded-full border border-border bg-card px-6 text-sm font-medium transition hover:bg-muted" postLoginRedirectURL="/dashboard">
                  I already have an account
                </LoginLink>
              </>
            )}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">Private by default. Yours to keep.</p>
        </div>

        <div className="relative mx-auto w-full max-w-lg">
          <div className="absolute -left-7 top-16 size-24 rounded-full bg-amber-300/30 blur-2xl" />
          <div className="absolute -bottom-5 -right-5 size-32 rounded-full bg-primary/20 blur-2xl" />
          <div className="relative rotate-1 rounded-[2rem] border border-border bg-card p-4 shadow-2xl shadow-primary/10 sm:p-6">
            <div className="flex items-center justify-between px-1 pb-5">
              <div>
                <p className="text-xs font-medium text-primary">A moment in time</p>
                <p className="mt-1 text-lg font-semibold">Sunday by the sea</p>
              </div>
              <BookHeart className="size-5 text-rose-400" />
            </div>
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-gradient-to-br from-sky-200 via-amber-100 to-rose-200">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_55%_78%,#f8d69c_0%,#f3bb91_20%,transparent_43%),linear-gradient(180deg,#c8e3ee_0%,#e8e7d6_48%,#89aeb2_49%,#567b82_100%)]" />
              <div className="absolute bottom-0 left-0 right-0 h-1/3 bg-[linear-gradient(170deg,transparent_10%,#799da0_11%,#52787e_48%,#345d67_100%)]" />
              <div className="absolute bottom-5 left-5 rounded-xl bg-white/80 px-3 py-2 text-xs font-medium text-zinc-800 backdrop-blur">California coast · June 14</div>
            </div>
            <div className="flex items-center justify-between px-1 pt-4">
              <div className="flex items-center gap-2 text-sm text-muted-foreground"><Images className="size-4" /> 3 photos</div>
              <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">Vacations</span>
            </div>
          </div>
          <div className="absolute -bottom-9 -left-5 rounded-2xl border border-border bg-card px-4 py-3 shadow-lg sm:-left-10">
            <p className="text-xs text-muted-foreground">Your memories</p>
            <p className="mt-0.5 text-lg font-semibold">Worth coming back to.</p>
          </div>
        </div>
      </section>

      <footer className="relative mx-auto flex w-full max-w-7xl flex-col gap-3 border-t border-border px-5 py-5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <span>Replay — your life, remembered.</span>
        <span>Made for moments that matter.</span>
      </footer>
    </main>
  );
}
