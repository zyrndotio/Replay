"use client";

import { useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { CreateMemoryModal } from "@/components/create-memory-modal";
import { AccountSettingsModal } from "@/components/settings/account-settings-modal";
import { SpaceProvider, useSpaceContext } from "@/components/spaces/space-context";
import { SpaceSwitcher } from "@/components/spaces/space-switcher";
import { VaultProvider, useVault } from "@/components/security/vault-context";
import { UnlockGuard } from "@/components/security/unlock-guard";
import { ModerationToast } from "@/components/moderation-toast";
import { AppToast } from "@/components/app-toast";
import { ThemeToggle } from "@/components/theme-toggle";
import { ReplayLogo } from "@/components/brand/replay-logo";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  BookHeart,
  CalendarDays,
  Images,
  LayoutDashboard,
  MessageSquareText,
  Plus,
  Settings2,
  LockKeyhole,
} from "lucide-react";
import { useConvexAuth, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { useQuery } from "convex/react";
import type { Id } from "../../convex/_generated/dataModel";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";

const navigation = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/timeline", label: "Timeline", icon: CalendarDays },
  { href: "/stream", label: "Stream", icon: MessageSquareText },
  { href: "/gallery", label: "Gallery", icon: Images },
  { href: "/favorites", label: "Favorites", icon: BookHeart },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <SpaceProvider>
      <VaultProvider>
        <AppShellContent>{children}</AppShellContent>
      </VaultProvider>
    </SpaceProvider>
  );
}

function AppShellContent({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading } = useKindeBrowserClient();
  const { isAuthenticated: convexAuthenticated, isLoading: convexLoading } =
    useConvexAuth();
  const profile = useQuery(
    api.profiles.getMyProfile,
    convexAuthenticated ? {} : "skip"
  );
  const reactivateAccount = useMutation(api.accounts.reactivateMyAccount);
  const { activeSpace, activeSpaceId } = useSpaceContext();
  const vault = useVault();
  const [createOpen, setCreateOpen] = useState(false);
  const [focusSearchAfterNavigation, setFocusSearchAfterNavigation] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reactivating, setReactivating] = useState(false);
  const [reactivationError, setReactivationError] = useState("");
  const [dismissedSpaceId, setDismissedSpaceId] = useState<Id<"spaces"> | null>(null);
  const spaceScope = activeSpaceId ? `space:${activeSpaceId}` : "";
  const spaceLocked =
    Boolean(activeSpace?.isLocked) && !vault.isUnlocked(spaceScope);

  useEffect(() => {
    const openSettings = () => setSettingsOpen(true);
    window.addEventListener("replay:open-settings", openSettings);
    return () => window.removeEventListener("replay:open-settings", openSettings);
  }, []);

  useEffect(() => {
    const focusSearch = () => {
      const input = document.querySelector<HTMLInputElement>("[data-replay-search]");
      input?.focus();
      input?.select();
    };
    const handleShortcuts = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        if (pathname === "/timeline" || pathname === "/favorites") {
          focusSearch();
        } else {
          setFocusSearchAfterNavigation(true);
          router.push("/timeline");
        }
        return;
      }

      const target = event.target;
      const isTyping =
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
      if (
        event.key.toLowerCase() !== "n" ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.shiftKey ||
        isTyping ||
        document.querySelector('[data-slot="dialog-content"]') ||
        !window.matchMedia("(min-width: 768px)").matches
      ) {
        return;
      }
      event.preventDefault();
      setCreateOpen(true);
    };
    window.addEventListener("keydown", handleShortcuts);
    return () => window.removeEventListener("keydown", handleShortcuts);
  }, [pathname, router]);

  useEffect(() => {
    if (!focusSearchAfterNavigation || pathname !== "/timeline") return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector<HTMLInputElement>("[data-replay-search]")?.focus();
      setFocusSearchAfterNavigation(false);
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusSearchAfterNavigation, pathname]);

  useEffect(() => {
    const root = document.documentElement;
    if (profile?.accentTheme) {
      root.dataset.accent = profile.accentTheme;
    }
    if (profile?.fontVibe) {
      root.dataset.fontVibe = profile.fontVibe;
    }
  }, [profile?.accentTheme, profile?.fontVibe]);

  function navLink({ href, label, icon: Icon }: (typeof navigation)[number], mobile = false) {
    const active = pathname === href;
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={
          mobile
            ? `flex min-h-11 min-w-[44px] flex-1 flex-col items-center justify-center gap-1 py-1 text-[10px] font-medium ${active ? "text-primary" : "text-muted-foreground"}`
            : `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${active ? "bg-primary/10 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"}`
        }
      >
        <Icon className={mobile ? "size-5" : "size-[18px]"} />
        <span>{label}</span>
      </Link>
    );
  }

  async function reactivateJournal() {
    setReactivating(true);
    setReactivationError("");
    try {
      await reactivateAccount({});
    } catch (caught) {
      setReactivationError(
        caught instanceof Error ? caught.message : "Could not reactivate your journal."
      );
    } finally {
      setReactivating(false);
    }
  }

  return (
    <>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border bg-card/80 px-5 py-6 backdrop-blur md:flex">
        <Link href="/dashboard" aria-label="Replay home" className="mb-9 flex flex-col gap-1 px-2">
          <ReplayLogo className="h-14 w-auto self-start" />
          <span className="pl-1 text-xs text-muted-foreground">Your life, remembered</span>
        </Link>
        <div className="mb-4"><SpaceSwitcher /></div>
        <Button className="mb-7 h-11 w-full justify-start gap-2 rounded-xl" onClick={() => setCreateOpen(true)}>
          <Plus className="size-4" /> New memory
        </Button>
        <nav className="space-y-1" aria-label="Main navigation">
          {navigation.map((item) => navLink(item))}
        </nav>
        <div className="mt-auto space-y-4">
          {vault.canLock && (
            <Button variant="outline" className="w-full justify-start gap-3 rounded-xl" onClick={vault.lockNow}>
              <LockKeyhole className="size-4" /> Lock now
            </Button>
          )}
          <ThemeToggle />
          <div className="border-t border-border pt-4">
            <div className="flex min-w-0 items-center gap-3">
              <button type="button" onClick={() => setSettingsOpen(true)} className="flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2 py-2 text-left transition hover:bg-muted" aria-label="Open account settings">
                <Avatar>
                  {user?.picture && <AvatarImage src={user.picture} alt="" />}
                  <AvatarFallback>{profile?.nickname?.[0] ?? user?.given_name?.[0] ?? "R"}</AvatarFallback>
                </Avatar>
                <span className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {isLoading ? "Loading profile…" : profile?.nickname || user?.given_name || "Your account"}
                </p>
                <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                </span>
                <Settings2 className="size-4 text-muted-foreground" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      <header className="fixed inset-x-0 top-0 z-30 flex h-[calc(4rem+env(safe-area-inset-top))] items-center justify-between border-b border-border bg-background/90 px-3 pt-[env(safe-area-inset-top)] backdrop-blur md:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <Link href="/dashboard" aria-label="Replay home" className="flex shrink-0 items-center gap-2 font-semibold">
            <ReplayLogo className="h-8 w-auto max-w-[112px]" />
          </Link>
          <SpaceSwitcher compact />
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {vault.canLock && <button type="button" aria-label="Lock journal now" onClick={vault.lockNow} className="rounded-full p-2 text-muted-foreground hover:bg-muted"><LockKeyhole className="size-4" /></button>}
          <button type="button" aria-label="Open account settings" onClick={() => setSettingsOpen(true)} className="rounded-full p-1.5 hover:bg-muted">
            <Avatar size="sm">
              {user?.picture && <AvatarImage src={user.picture} alt="" />}
              <AvatarFallback>{profile?.nickname?.[0] ?? user?.given_name?.[0] ?? "R"}</AvatarFallback>
            </Avatar>
          </button>
        </div>
      </header>

      <nav
        className="fixed inset-x-0 bottom-0 z-30 flex items-end border-t border-border bg-background/95 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
        aria-label="Mobile navigation"
      >
        {navigation.slice(0, 2).map((item) => navLink(item, true))}
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="-mt-7 flex min-h-11 min-w-[44px] flex-1 flex-col items-center gap-1 py-1 text-[10px] font-semibold text-primary"
          aria-label="Create a new memory"
        >
          <span className="flex size-14 items-center justify-center rounded-full border-4 border-background bg-primary text-primary-foreground shadow-lg shadow-primary/25">
            <Plus className="size-6" />
          </span>
          <span>New memory</span>
        </button>
        {navigation.slice(2).map((item) => navLink(item, true))}
      </nav>

      <main className="min-h-screen pt-[calc(5rem+env(safe-area-inset-top))] pb-24 md:ml-64 md:pt-0 md:pb-10">
        <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 md:px-8 md:py-10">
          {convexLoading ? (
            <p className="py-16 text-center text-sm text-muted-foreground">
              Connecting to your journal…
            </p>
          ) : convexAuthenticated ? (
            profile === undefined ? (
              <p className="py-16 text-center text-sm text-muted-foreground">Preparing your account…</p>
            ) : profile?.isDeactivated ? (
              <div className="mx-auto max-w-lg rounded-3xl border border-border bg-card px-6 py-12 text-center shadow-sm">
                <h1 className="font-heading text-2xl font-semibold">Your journal is paused</h1>
                <p className="mt-2 text-sm leading-6 text-muted-foreground">
                  Your profile and posts are hidden. Reactivate to return to your memories and Friends Circle.
                </p>
                {reactivationError && <p role="alert" className="mt-4 text-sm text-destructive">{reactivationError}</p>}
                <Button className="mt-5" disabled={reactivating} onClick={() => void reactivateJournal()}>
                  {reactivating ? "Reactivating…" : "Reactivate Journal"}
                </Button>
                <form action="/api/auth/logout" method="get" className="mt-3">
                  <Button type="submit" variant="ghost">Sign out</Button>
                </form>
              </div>
            ) : !vault.ready ? (
              <p className="py-16 text-center text-sm text-muted-foreground">Preparing your journal…</p>
            ) : vault.isJournalLocked ? (
              <div className="mx-auto max-w-lg rounded-3xl border border-border bg-card px-6 py-12 text-center">
                <LockKeyhole className="mx-auto size-8 text-primary" />
                <h1 className="mt-4 font-heading text-xl font-semibold">Your journal is tucked away</h1>
                <p className="mt-2 text-sm text-muted-foreground">Unlock the Replay session to continue.</p>
              </div>
            ) : spaceLocked ? (
              <div className="mx-auto max-w-lg rounded-3xl border border-border bg-card px-6 py-12 text-center">
                <LockKeyhole className="mx-auto size-8 text-primary" />
                <h1 className="mt-4 font-heading text-xl font-semibold">{activeSpace?.name} is tucked away</h1>
                <p className="mt-2 text-sm text-muted-foreground">Unlock this space to see its shared memories.</p>
                <Button className="mt-5" onClick={() => setDismissedSpaceId(null)}>Unlock space</Button>
              </div>
            ) : (
              children
            )
          ) : (
            <div className="mx-auto max-w-xl rounded-3xl border border-border bg-card px-6 py-12 text-center">
              <h1 className="text-xl font-semibold">Your journal couldn’t connect</h1>
              <p className="mt-3 text-sm leading-6 text-muted-foreground">
                Kinde signed you in, but Convex couldn’t verify the session. Check
                that the Kinde issuer and application ID in{" "}
                <code className="rounded bg-muted px-1.5 py-0.5">convex/auth.config.ts</code>{" "}
                match your Kinde app, then run <code className="rounded bg-muted px-1.5 py-0.5">bunx convex dev</code>.
              </p>
              <form action="/api/auth/logout" method="get" className="mt-6">
                <button className="rounded-full border border-border px-4 py-2 text-sm font-medium hover:bg-muted">
                  Sign out and try again
                </button>
              </form>
            </div>
          )}
        </div>
      </main>
      <CreateMemoryModal open={createOpen} onOpenChange={setCreateOpen} />
      <AccountSettingsModal open={settingsOpen} onOpenChange={setSettingsOpen} />
      <UnlockGuard
        open={vault.isJournalLocked}
        scope="journal"
        title="Your Replay journal"
        description="Use your device passkey or six-digit backup code to unlock this browser session."
        onOpenChange={() => undefined}
      />
      <UnlockGuard
        open={spaceLocked && dismissedSpaceId !== activeSpaceId && !vault.isJournalLocked}
        scope={spaceScope}
        title={activeSpace?.name ?? "Shared space"}
        description="Use your device passkey or six-digit backup code to unlock this shared space."
        onOpenChange={(open) => {
          if (!open && activeSpaceId) setDismissedSpaceId(activeSpaceId);
        }}
      />
      <ModerationToast />
      <AppToast />
    </>
  );
}
