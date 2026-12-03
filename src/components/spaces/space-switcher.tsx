"use client";

import { AlertDialog } from "@base-ui/react/alert-dialog";
import { api } from "../../../convex/_generated/api";
import { LockRemovalVerificationDialog } from "@/components/security/lock-removal-verification-dialog";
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
import { friendlyErrorMessage } from "@/lib/friendly-error";
import type { LockVerificationProof } from "@/lib/security-types";
import { useAction, useConvexAuth, useMutation, useQuery } from "convex/react";
import { useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { Check, ChevronDown, Copy, LockKeyhole, LockKeyholeOpen, Plus, Trash2, UsersRound } from "lucide-react";
import { useState } from "react";

export function SpaceSwitcher({ compact = false }: { compact?: boolean }) {
  const { user } = useKindeBrowserClient();
  const { spaces, spacesLoaded, activeSpace, activeSpaceId, selectSpace } = useSpaceContext();
  const createSpace = useMutation(api.spaces.createSpace);
  const joinSpace = useMutation(api.spaces.joinSpace);
  const leaveSpace = useAction(api.r2.leaveSpace);
  const removeMember = useMutation(api.spaces.removeMember);
  const deleteSpace = useAction(api.r2.deleteSpace);
  const toggleLock = useMutation(api.security.toggleSpaceLock);
  const { isAuthenticated } = useConvexAuth();
  const queryArgs = isAuthenticated ? {} : "skip";
  const security = useQuery(api.security.getMySecurity, queryArgs);
  const profile = useQuery(api.profiles.getMyProfile, queryArgs);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogMode, setDialogMode] = useState<"create" | "join" | "manage">("create");
  const [managedSpaceId, setManagedSpaceId] = useState<UserSpace["_id"] | null>(null);
  const [lockRemoval, setLockRemoval] = useState<{
    spaceId: UserSpace["_id"];
    kind: "unlock" | "delete" | "leave";
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserSpace | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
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
        setDialogOpen(false);
        window.dispatchEvent(new CustomEvent("replay:toast", {
          detail: {
            message: `Welcome to ${name.trim()}! Invite code: ${result.inviteCode}`,
            actionLabel: "Copy invite code",
            copyText: result.inviteCode,
          },
        }));
      } else {
        const spaceId = await joinSpace({
          inviteCode: inviteCode.toUpperCase(),
          displayName: profile?.nickname,
        });
        selectSpace(spaceId);
        setMessage("You joined the space.");
      }
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not update your spaces."));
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
    if (
      managedSpace.role === "owner" &&
      managedSpace.memberCount === 1 &&
      managedSpace.isLocked
    ) {
      setLockRemoval({ kind: "leave", spaceId: managedSpace._id });
      return;
    }
    setBusy(true);
    setError("");
    try {
      await leaveSpace({ spaceId: managedSpace._id });
      if (activeSpaceId === managedSpace._id) selectSpace(null);
      setDialogOpen(false);
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not leave this space."));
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
      setError(friendlyErrorMessage(caught, "Could not remove this member."));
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
    if (!security?.hasPin && !security?.hasPasskey) {
      window.dispatchEvent(new Event("replay:open-settings"));
      setError("Set up your in-app lock in Account Settings before locking a space.");
      return;
    }
    if (currentlyLocked) {
      setLockRemoval({ kind: "unlock", spaceId });
      return;
    }
    setBusy(true);
    try {
      await toggleLock({ spaceId, isLocked: true });
      setMessage("Space will lock when you leave it.");
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not change the space lock."));
    } finally {
      setBusy(false);
    }
  }

  async function deleteSpaceNow(
    spaceId: UserSpace["_id"],
    proof?: LockVerificationProof
  ) {
    setBusy(true);
    setError("");
    try {
      await deleteSpace({ spaceId, ...proof });
      selectSpace(null);
      setManagedSpaceId(null);
      setDeleteConfirmOpen(false);
      setDialogOpen(false);
      setMessage("");
      window.dispatchEvent(new CustomEvent("replay:toast", {
        detail: { message: "Space and its shared memories were deleted." },
      }));
    } finally {
      setBusy(false);
    }
  }

  async function confirmDeleteSpace() {
    if (!deleteTarget) return;
    if (deleteTarget.isLocked) {
      setDeleteConfirmOpen(false);
      setLockRemoval({ kind: "delete", spaceId: deleteTarget._id });
      return;
    }
    try {
      await deleteSpaceNow(deleteTarget._id);
    } catch (caught) {
      console.error("Could not delete the space:", caught);
      setError(friendlyErrorMessage(caught, "Could not delete the space."));
    }
  }

  async function verifySpaceAction(proof: LockVerificationProof) {
    if (!lockRemoval) return;
    const action = lockRemoval;
    setBusy(true);
    setError("");
    try {
      if (action.kind === "unlock") {
        await toggleLock({ spaceId: action.spaceId, isLocked: false, ...proof });
        setMessage("Space lock turned off.");
      } else if (action.kind === "delete") {
        await deleteSpaceNow(action.spaceId, proof);
      } else {
        await leaveSpace({ spaceId: action.spaceId, ...proof });
        if (activeSpaceId === action.spaceId) selectSpace(null);
        setManagedSpaceId(null);
        setDialogOpen(false);
        setMessage("Space and its shared memories were deleted.");
      }
      setLockRemoval(null);
    } catch (caught) {
      if (action.kind === "delete") console.error("Could not delete the space:", caught);
      setError(friendlyErrorMessage(caught, "Could not verify this change."));
      throw caught;
    } finally {
      setBusy(false);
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
              <DropdownMenuItem onClick={() => openMembers(space)} className="ml-8 min-h-8 rounded-lg text-xs text-muted-foreground">
                <UsersRound className="size-3.5" /> Manage space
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
      {message && <p role="status" className="mt-2 max-w-full break-words text-xs text-muted-foreground [overflow-wrap:anywhere]">{message}</p>}
      {error && <p role="alert" className="mt-2 max-w-full break-words rounded-xl bg-destructive/10 p-2 text-xs text-destructive [overflow-wrap:anywhere]">{error}</p>}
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
                  <Button
                    type="button"
                    variant="outline"
                    className="mt-3 w-full justify-start"
                    disabled={busy}
                    onClick={() => void toggleSpace(managedSpace._id, Boolean(managedSpace.isLocked))}
                  >
                    {managedSpace.isLocked ? <LockKeyholeOpen className="size-4" /> : <LockKeyhole className="size-4" />}
                    {managedSpace.isLocked ? "Turn off space lock" : "Lock this space"}
                  </Button>
                </div>
              )}
              {message && <p role="status" className="text-sm text-emerald-700">{message}</p>}
              {error && <p role="alert" className="max-w-full break-words rounded-xl bg-destructive/10 p-2 text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
              <div className="flex justify-between gap-2 border-t border-border pt-4">
                <Button type="button" variant="destructive" onClick={() => void leaveSelectedSpace()} disabled={busy}>Leave space</Button>
                {managedSpace.role === "owner" && (
                  <Button
                    type="button"
                    variant="destructive"
                    onClick={() => {
                      setDeleteTarget(managedSpace);
                      setDeleteConfirmOpen(true);
                    }}
                    disabled={busy}
                  >
                    <Trash2 className="size-4" /> Delete space
                  </Button>
                )}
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
            {error && <p role="alert" className="max-w-full break-words text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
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
      <AlertDialog.Root
        open={deleteConfirmOpen}
        onOpenChange={(open) => setDeleteConfirmOpen(open)}
      >
        <AlertDialog.Portal>
          <AlertDialog.Backdrop className="fixed inset-0 z-[60] bg-black/35 backdrop-blur-sm" />
          <AlertDialog.Viewport className="fixed inset-0 z-[60] grid place-items-center p-4">
            <AlertDialog.Popup className="w-full max-w-md rounded-3xl border border-border bg-popover p-6 text-popover-foreground shadow-2xl">
              <AlertDialog.Title className="font-heading text-xl font-semibold">
                Delete {deleteTarget?.name ?? "this space"}?
              </AlertDialog.Title>
              <AlertDialog.Description className="mt-2 text-sm leading-6 text-muted-foreground">
                This will remove all members and permanently delete shared memories in this group.
              </AlertDialog.Description>
              {error && <p role="alert" className="mt-3 max-w-full break-words text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
              <div className="mt-6 flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeleteConfirmOpen(false)}
                  disabled={busy}
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => void confirmDeleteSpace()}
                  disabled={busy || !deleteTarget}
                >
                  {busy ? "Deleting…" : "Delete space"}
                </Button>
              </div>
            </AlertDialog.Popup>
          </AlertDialog.Viewport>
        </AlertDialog.Portal>
      </AlertDialog.Root>
      <LockRemovalVerificationDialog
        open={lockRemoval !== null}
        target={
          lockRemoval?.kind === "unlock"
            ? `space:${lockRemoval.spaceId}`
            : lockRemoval
              ? `delete-space:${lockRemoval.spaceId}`
              : ""
        }
        title={
          lockRemoval?.kind === "unlock"
            ? "turn off this space lock"
            : lockRemoval?.kind === "leave"
              ? "leave and delete this locked space"
              : "delete this locked space"
        }
        onOpenChange={(open) => {
          if (!open) setLockRemoval(null);
        }}
        onVerified={verifySpaceAction}
      />
    </>
  );
}
