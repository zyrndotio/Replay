"use client";

import { api } from "../../../convex/_generated/api";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { VaultSetupModal } from "@/components/security/vault-setup-modal";
import { useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { PortalLink } from "@kinde-oss/kinde-auth-nextjs/components";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Check, LogOut, Palette, ShieldCheck, Sparkles } from "lucide-react";
import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { CONTENT_SAFETY_MESSAGE, checkTextSafety, notifyModerationToast } from "@/lib/moderation";
import { friendlyErrorMessage } from "@/lib/friendly-error";

const accents = [
  { id: "peach", label: "Peach Blossom", color: "#ffb5a7" },
  { id: "sage", label: "Sage Meadow", color: "#a9c5b2" },
  { id: "honey", label: "Honey Cream", color: "#eacb83" },
  { id: "lavender", label: "Lavender Mist", color: "#c5b2d0" },
] as const;

type ProfileDraft = {
  nickname: string;
  bio: string;
  cardStyle: string;
  accentTheme: string;
  fontVibe: string;
  scrapbookDecorations: boolean;
};

export function AccountSettingsModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useKindeBrowserClient();
  const { isAuthenticated } = useConvexAuth();
  const profile = useQuery(
    api.profiles.getMyProfile,
    isAuthenticated ? {} : "skip"
  );
  const saveProfile = useMutation(api.profiles.saveMyProfile);
  const { theme, setTheme } = useTheme();
  const [vaultOpen, setVaultOpen] = useState(false);
  const [draft, setDraft] = useState<ProfileDraft | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");
  const values: ProfileDraft = draft ?? {
    nickname: profile?.nickname ?? "",
    bio: profile?.bio ?? "",
    cardStyle: profile?.cardStyle ?? "polaroid",
    accentTheme: profile?.accentTheme ?? "peach",
    fontVibe: profile?.fontVibe ?? "cozy",
    scrapbookDecorations: profile?.scrapbookDecorations ?? true,
  };

  useEffect(() => {
    const root = document.documentElement;
    if (open) {
      root.dataset.accent = values.accentTheme;
      root.dataset.fontVibe = values.fontVibe;
    } else {
      root.dataset.accent = profile?.accentTheme ?? "peach";
      root.dataset.fontVibe = profile?.fontVibe ?? "cozy";
    }
  }, [open, profile?.accentTheme, profile?.fontVibe, values.accentTheme, values.fontVibe]);

  function updateDraft(patch: Partial<ProfileDraft>) {
    setDraft((current) => ({
      nickname: current?.nickname ?? profile?.nickname ?? "",
      bio: current?.bio ?? profile?.bio ?? "",
      cardStyle: current?.cardStyle ?? profile?.cardStyle ?? "polaroid",
      accentTheme: current?.accentTheme ?? profile?.accentTheme ?? "peach",
      fontVibe: current?.fontVibe ?? profile?.fontVibe ?? "cozy",
      scrapbookDecorations: current?.scrapbookDecorations ?? profile?.scrapbookDecorations ?? true,
      ...patch,
    }));
  }

  async function persistProfile() {
    if (!checkTextSafety(`${values.nickname}\n${values.bio}`)) {
      notifyModerationToast();
      setFeedback(CONTENT_SAFETY_MESSAGE);
      return;
    }
    setSaving(true);
    setFeedback("");
    try {
      await saveProfile({
        nickname: values.nickname.trim() || undefined,
        bio: values.bio.trim() || undefined,
        cardStyle: values.cardStyle,
        accentTheme: values.accentTheme,
        fontVibe: values.fontVibe,
        scrapbookDecorations: values.scrapbookDecorations,
      });
      setFeedback("Your cozy settings are saved.");
    } catch (caught) {
      const message = friendlyErrorMessage(caught, "Could not save your settings.");
      if (message === CONTENT_SAFETY_MESSAGE) notifyModerationToast();
      setFeedback(message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="w-[calc(100vw-2rem)] max-h-[90dvh] overflow-y-auto rounded-3xl p-4 sm:max-w-[540px] sm:p-6">
          <DialogHeader>
            <DialogTitle className="font-heading text-2xl">Your little corner</DialogTitle>
            <DialogDescription>Make Replay feel like home.</DialogDescription>
          </DialogHeader>
          <Tabs defaultValue="profile" className="w-full">
            <TabsList className="grid h-auto w-full grid-cols-4 gap-1">
              <TabsTrigger value="profile" className="py-2 text-xs sm:text-sm">Profile</TabsTrigger>
              <TabsTrigger value="appearance" className="py-2 text-xs sm:text-sm">Appearance</TabsTrigger>
              <TabsTrigger value="security" className="py-2 text-xs sm:text-sm">Security</TabsTrigger>
              <TabsTrigger value="signout" className="py-2 text-xs sm:text-sm">Sign out</TabsTrigger>
            </TabsList>

            <TabsContent value="profile" className="mt-5 space-y-5">
              <div className="flex items-center gap-3 rounded-2xl bg-muted/50 p-4">
                <Avatar size="lg">
                  {user?.picture && <AvatarImage src={user.picture} alt="" />}
                  <AvatarFallback>{user?.given_name?.[0] ?? "R"}</AvatarFallback>
                </Avatar>
                <div className="min-w-0">
                  <p className="truncate font-medium">{user?.given_name || user?.email || "Replay member"}</p>
                  <p className="truncate text-sm text-muted-foreground">{user?.email}</p>
                  <p className="mt-1 text-xs text-muted-foreground">Your sign-in details are managed securely by Kinde.</p>
                </div>
                <div
                  className="rounded-2xl border border-border bg-card p-4 shadow-sm transition-shadow"
                  style={{ boxShadow: `0 8px 26px ${accents.find((accent) => accent.id === values.accentTheme)?.color ?? accents[0].color}55` }}
                >
                  <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Your Replay banner</p>
                  <p className="mt-2 font-heading text-xl font-semibold">{values.nickname || user?.given_name || "Your little corner"}</p>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">{values.bio || "A warm place for the moments that matter."}</p>
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="profile-nickname">Nickname</Label>
                  <Input id="profile-nickname" maxLength={60} value={values.nickname} onChange={(event) => updateDraft({ nickname: event.target.value })} placeholder="What should we call you?" />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="profile-card-style">Memory card style</Label>
                  <select id="profile-card-style" className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm" value={values.cardStyle} onChange={(event) => updateDraft({ cardStyle: event.target.value })}>
                    <option value="polaroid">Polaroid Frame</option>
                    <option value="modern">Modern Rounded</option>
                  </select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-bio">A little about you</Label>
                <Textarea id="profile-bio" maxLength={300} rows={3} value={values.bio} onChange={(event) => updateDraft({ bio: event.target.value })} placeholder="The person behind these lovely memories…" />
              </div>
              {feedback && <p role="status" className="max-w-full break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{feedback}</p>}
              <div className="flex justify-end">
                <Button onClick={persistProfile} disabled={saving}>{saving ? "Saving…" : "Save profile"}</Button>
              </div>
            </TabsContent>

            <TabsContent value="appearance" className="mt-5 space-y-5">
              <div>
                <p className="font-medium">The mood</p>
                <p className="mt-1 text-sm text-muted-foreground">Choose a cozy light, twilight dark, or follow your device.</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[
                    { value: "light", label: "Cozy Light" },
                    { value: "dark", label: "Twilight Dark" },
                    { value: "system", label: "System" },
                  ].map((item) => (
                    <Button key={item.value} type="button" size="sm" variant="outline" aria-pressed={theme === item.value} onClick={() => setTheme(item.value)}>
                      <Palette className="size-4" /> {item.label}
                    </Button>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-medium">A little pop of color</p>
                <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {accents.map((accent) => (
                    <button
                      key={accent.id}
                      type="button"
                      aria-pressed={values.accentTheme === accent.id}
                      onClick={() => updateDraft({ accentTheme: accent.id })}
                      className="flex items-center gap-2 rounded-xl border border-border p-3 text-left text-xs transition hover:-translate-y-0.5 hover:bg-muted"
                    >
                      <span className="flex size-6 items-center justify-center rounded-full" style={{ backgroundColor: accent.color }}>
                        {values.accentTheme === accent.id && <Check className="size-4 text-foreground" />}
                      </span>
                      {accent.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="profile-font-vibe">Font vibe</Label>
                <select
                  id="profile-font-vibe"
                  className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
                  value={values.fontVibe}
                  onChange={(event) => updateDraft({ fontVibe: event.target.value })}
                >
                  <option value="cozy">Cozy Rounded</option>
                  <option value="storybook">Storybook Serif</option>
                  <option value="modern">Clean Modern</option>
                </select>
              </div>
              <label className="flex items-center justify-between gap-4 rounded-2xl border border-border bg-muted/30 p-4">
                <span>
                  <span className="block font-medium">Scrapbook stickers</span>
                  <span className="mt-1 block text-xs text-muted-foreground">Add a little tape and sparkle to Polaroid cards.</span>
                </span>
                <input
                  type="checkbox"
                  checked={values.scrapbookDecorations}
                  onChange={(event) => updateDraft({ scrapbookDecorations: event.target.checked })}
                  className="size-4 shrink-0 accent-primary"
                />
              </label>
              {feedback && <p role="status" className="max-w-full break-words text-sm text-muted-foreground [overflow-wrap:anywhere]">{feedback}</p>}
              <div className="flex justify-end">
                <Button onClick={persistProfile} disabled={saving}>{saving ? "Saving…" : "Save appearance"}</Button>
              </div>
            </TabsContent>

            <TabsContent value="security" className="mt-5 space-y-4">
              <div className="rounded-2xl border border-border bg-muted/30 p-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 size-5 text-primary" />
                  <div>
                    <p className="font-medium">Your Kinde account</p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Authenticator codes, SMS or email two-factor checks, and account sign-in passkeys are managed by Kinde.
                    </p>
                    <PortalLink className="mt-3 inline-flex text-sm font-medium text-primary underline-offset-4 hover:underline">
                      Open Kinde account settings
                    </PortalLink>
                  </div>
                </div>
              </div>
              <div className="rounded-2xl border border-border bg-primary/5 p-4">
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 size-5 text-primary" />
                  <div className="flex-1">
                    <p className="font-medium">Replay in-app session lock</p>
                    <p className="mt-1 text-sm leading-6 text-muted-foreground">
                      Add a device passkey and six-digit backup code to lock this browser while you step away. This is a privacy screen, not encryption of data stored in your signed-in Convex account.
                    </p>
                    <Button type="button" className="mt-3" variant="outline" onClick={() => setVaultOpen(true)}>Set up vault lock</Button>
                  </div>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="signout" className="mt-5">
              <div className="rounded-2xl border border-border bg-muted/30 p-5">
                <p className="font-medium">Leaving already?</p>
                <p className="mt-1 text-sm text-muted-foreground">Your memories will be here when you come back.</p>
                <form action="/api/auth/logout" method="get" className="mt-4">
                  <Button type="submit" variant="outline"><LogOut className="size-4" /> Sign out of Replay</Button>
                </form>
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
      <VaultSetupModal open={vaultOpen} onOpenChange={setVaultOpen} />
    </>
  );
}
