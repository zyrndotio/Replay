"use client";

import { api } from "../../../convex/_generated/api";
import { useSpaceContext } from "@/components/spaces/space-context";
import type { UserSpace } from "@/components/spaces/space-context";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { Check, ChevronDown, Copy, LockKeyhole, LockKeyholeOpen, Plus, UsersRound } from "lucide-react";
import { useState } from "react";

export function SpaceSwitcher({ compact = false }: { compact?: boolean }) {
  const { user } = useKindeBrowserClient();
  const { spaces, spacesLoaded, activeSpace, activeSpaceId, selectSpace } = useSpaceContext();
  const createSpace = useMutation(api.spaces.createSpace);
  const joinSpace = useMutation(api.spaces.joinSpace);
  const leaveSpace = useMutation(api.spaces.leaveSpace);
  const removeMember = useMutation(api.spaces.removeMember);
  const toggleLock = useMutation(api.security.toggleSpaceLock);
  const { isAuthenticated } = useConvexAuth();
  const queryArgs = isAuthenticated ? {} : "skip";
  const security = useQuery(api.security.getMySecurity, queryArgs);
  const profile = useQuery(api.profiles.getMyProfile, queryArgs);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "join" | "manage">("create");
  const [managedSpaceId, setManagedSpaceId] = useState<UserSpace["_id"] | null>(null);
  const [name, setName] = useState("");
  const [inviteCode, setInviteCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const managedSpace = spaces.find((space) => space._id === managedSpaceId) ?? null;

  function openDialog(mode: "create" | "join") {
    setDialogMode(mode);
    setName("");
    setInviteCode("");
    setMessage("");
    setError("");
    setDialogOpen(true);
  }

  function openMembers(space: UserSpace) {
    setDialogMode("manage");
    setManagedSpaceId(space._id);
    setMessage("");
    setError("");
    setDialogOpen(true);
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (dialogMode === "create") {
        const result = await createSpace({ name, displayName: profile?.nickname });
        selectSpace(result.spaceId);
        setMessage(`Space created! Share invite code ${result.inviteCode} with up to four people.`);
      } else {
        const spaceId = await joinSpace({
          inviteCode: inviteCode.toUpperCase(),
          displayName: profile?.nickname,
        });
        selectSpace(spaceId);
        setMessage("You joined the space.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update your spaces.");
    } finally {
      setBusy(false);
    }
  }

  async function leaveSelectedSpace() {
    if (!managedSpace) return;
    const warning = managedSpace.role === "owner" && managedSpace.memberCount === 1
      ? "You are the only member. Leaving will delete this space and its shared memories. Continue?"
      : managedSpace.role === "owner"
        ? "Leaving will transfer ownership to the longest-standing member. Continue?"
        : "Leave this shared space?";
    if (!window.confirm(warning)) return;
    setBusy(true);
    setError("");
    try {
      await leaveSpace({ spaceId: managedSpace._id });
      if (activeSpaceId === managedSpace._id) selectSpace(null);
      setDialogOpen(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not leave this space.");
    } finally {
      setBusy(false);
    }
  }

  async function removeSpaceMember(userId: string) {
    if (!managedSpace) return;
    const member = managedSpace.members.find((item) => item.userId === userId);
    if (!member || !window.confirm(`Remove ${member.displayName} from ${managedSpace.name}?`)) return;
    setBusy(true);
    setError("");
    try {
      await removeMember({ spaceId: managedSpace._id, userId });
      setMessage(`${member.displayName} was removed from the space.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove this member.");
    } finally {
      setBusy(false);
    }
  }

  async function copyInvite(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      setMessage("Invite code copied.");
    } catch {
      setError("Could not copy the invite code. Please select it and copy it manually.");
    }
  }

  async function toggleSpace(spaceId: typeof activeSpaceId, currentlyLocked: boolean) {
    if (!spaceId) return;
    setError("");
    if (!security?.hasPin && !security?.webauthnCredentialId) {
      window.dispatchEvent(new Event("replay:open-settings"));
      setError("Set up your in-app lock in Account Settings before locking a space.");
      return;
    }
    try {
      await toggleLock({ spaceId, isLocked: !currentlyLocked });
      setMessage(currentlyLocked ? "Space lock turned off." : "Space will lock when you leave it.");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change the space lock.");
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={`flex w-full items-center gap-2 rounded-2xl border border-border bg-card/80 px-3 text-left shadow-sm transition hover:bg-muted ${compact ? "h-10 max-w-[125px] px-2" : "h-12"}`}
          aria-label="Switch journal space"
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            {activeSpace ? <UsersRound className="size-4" /> : <span aria-hidden>♡</span>}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-semibold">{activeSpace?.name ?? "My Personal Journal"}</span>
            <span className="block text-[10px] text-muted-foreground">
              {activeSpace ? `${activeSpace.memberCount}/5 members` : "Just for you"}
            </span>
          </span>
          {activeSpace?.isLocked && <LockKeyhole className="size-3.5 text-primary" />}
          <ChevronDown className="size-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-72 rounded-2xl p-2" align="start">
          <div className="px-1.5 py-1 text-xs font-medium text-muted-foreground">Choose your journal</div>
          <DropdownMenuItem onClick={() => selectSpace(null)} className="min-h-11 rounded-xl">
            <span className="flex size-7 items-center justify-center rounded-lg bg-primary/10">♡</span>
            <span className="flex-1">My Personal Journal</span>
            {!activeSpaceId && <Check className="size-4 text-primary" />}
          </DropdownMenuItem>
          {spaces.map((space) => (
            <div key={space._id}>
              <DropdownMenuItem onClick={() => selectSpace(space._id)} className="min-h-12 rounded-xl">
                <span className="flex size-7 items-center justify-center rounded-lg bg-accent text-accent-foreground">
                  <UsersRound className="size-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{space.name}</span>
                  <span className="text-[10px] text-muted-foreground">{space.memberCount}/5 members</span>
                </span>
                {space.isLocked && <LockKeyhole className="size-3.5 text-primary" />}
                {activeSpaceId === space._id && <Check className="size-4 text-primary" />}
              </DropdownMenuItem>
              {space.role === "owner" && (
                <DropdownMenuItem
                  onClick={() => void toggleSpace(space._id, Boolean(space.isLocked))}
                  className="ml-8 min-h-8 rounded-lg text-xs text-muted-foreground"
                >
                  {space.isLocked ? <LockKeyholeOpen className="size-3.5" /> : <LockKeyhole className="size-3.5" />}
                  {space.isLocked ? "Turn off space lock" : "Lock this space"}
                </DropdownMenuItem>
              )}
              {space.role === "owner" && (
                <DropdownMenuItem onClick={() => void copyInvite(space.inviteCode)} className="ml-8 min-h-8 rounded-lg text-xs text-muted-foreground">
                  <Copy className="size-3.5" /> Copy invite code
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={() => openMembers(space)} className="ml-8 min-h-8 rounded-lg text-xs text-muted-foreground">
                <UsersRound className="size-3.5" /> Members and space settings
              </DropdownMenuItem>
            </div>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => openDialog("create")} className="min-h-10 rounded-xl">
            <Plus className="size-4" /> Create a family or team space
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => openDialog("join")} className="min-h-10 rounded-xl">
            <UsersRound className="size-4" /> Join with an invite code
          </DropdownMenuItem>
          {!spacesLoaded && <p className="px-2 py-2 text-xs text-muted-foreground">Loading your spaces…</p>}
        </DropdownMenuContent>
      </DropdownMenu>
      {message && <p role="status" className="mt-2 text-xs text-muted-foreground">{message}</p>}
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <DialogTitle>{dialogMode === "create" ? "Create a shared space" : dialogMode === "join" ? "Join a shared space" : managedSpace?.name ?? "Space members"}</DialogTitle>
            <DialogDescription>
              {dialogMode === "create"
                ? "Make a cozy spot for your family or team. Up to five people can join."
                : dialogMode === "join"
                  ? "Enter the six-character invitation code from the space owner."
                  : "Up to five people can share this family or team space."}
            </DialogDescription>
          </DialogHeader>
          {dialogMode === "manage" && managedSpace ? (
            <div className="space-y-4">
              <div className="space-y-2">
                {managedSpace.members.map((member) => (
                  <div key={member.userId} className="flex items-center gap-3 rounded-xl bg-muted/40 p-3">
                    <span className="flex size-9 items-center justify-center rounded-full bg-primary/15 font-semibold text-primary">{member.displayName.slice(0, 1).toUpperCase()}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{member.displayName}{member.userId === user?.id ? " (you)" : ""}</span>
                      <span className="text-xs capitalize text-muted-foreground">{member.role}</span>
                    </span>
                    {managedSpace.role === "owner" && member.userId !== user?.id && (
                      <Button type="button" size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => void removeSpaceMember(member.userId)}>Remove</Button>
                    )}
                  </div>
                ))}
              </div>
              {managedSpace.role === "owner" && (
                <div className="rounded-xl border border-border p-3">
                  <p className="text-sm font-medium">Invite code</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <code className="font-mono text-lg tracking-[0.3em]">{managedSpace.inviteCode}</code>
                    <Button type="button" variant="outline" size="sm" onClick={() => void copyInvite(managedSpace.inviteCode)}><Copy className="size-4" /> Copy</Button>
                  </div>
                </div>
              )}
              {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
              <div className="flex justify-between gap-2 border-t border-border pt-4">
                <Button type="button" variant="destructive" onClick={() => void leaveSelectedSpace()} disabled={busy}>Leave space</Button>
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Done</Button>
              </div>
            </div>
          ) : (
          <form onSubmit={submit} className="space-y-4">
            {dialogMode === "create" ? (
              <div className="space-y-2">
                <Label htmlFor="space-name">Space name</Label>
                <Input id="space-name" required maxLength={50} value={name} onChange={(event) => setName(event.target.value)} placeholder="The Parkers, Studio team…" />
              </div>
            ) : (
              <div className="space-y-2">
                <Label htmlFor="space-invite">Invite code</Label>
                <Input id="space-invite" required minLength={6} maxLength={6} autoCapitalize="characters" value={inviteCode} onChange={(event) => setInviteCode(event.target.value.replace(/[^a-z0-9]/gi, "").slice(0, 6).toUpperCase())} placeholder="ABC234" className="font-mono tracking-[0.3em]" />
              </div>
            )}
            {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={busy || dialogMode === "create" && !name.trim() || dialogMode === "join" && inviteCode.length !== 6}>
                {busy ? "One moment…" : dialogMode === "create" ? "Create space" : "Join space"}
              </Button>
            </div>
          </form>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
