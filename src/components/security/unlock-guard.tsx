"use client";

import { api } from "../../../convex/_generated/api";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { fromBase64Url, hashBackupCode } from "@/lib/vault-crypto";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Fingerprint, LockKeyhole, LoaderCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useVault } from "./vault-context";

export function UnlockGuard({
  open,
  scope,
  title,
  description = "Unlock this cozy corner to continue.",
  onOpenChange,
  onUnlocked,
}: {
  open: boolean;
  scope: string;
  title: string;
  description?: string;
  onOpenChange: (open: boolean) => void;
  onUnlocked?: () => void;
}) {
  const { isAuthenticated } = useConvexAuth();
  const security = useQuery(
    api.security.getMySecurity,
    isAuthenticated ? {} : "skip"
  );
  const verifyPinHash = useMutation(api.security.verifyPinHash);
  const { unlock } = useVault();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const triedPasskey = useRef(false);

  const callbacks = useRef({ onOpenChange, onUnlocked });
  useEffect(() => {
    callbacks.current = { onOpenChange, onUnlocked };
  }, [onOpenChange, onUnlocked]);

  const finishUnlock = useCallback(() => {
    unlock(scope);
    callbacks.current.onOpenChange(false);
    callbacks.current.onUnlocked?.();
    setPin("");
    setError("");
  }, [scope, unlock]);

  useEffect(() => {
    if (!open) {
      triedPasskey.current = false;
      return;
    }
    const credentialId = security?.webauthnCredentialId;
    if (!credentialId || triedPasskey.current) return;
    triedPasskey.current = true;
    if (!window.isSecureContext || !navigator.credentials) return;
    let active = true;
    const controller = new AbortController();
    navigator.credentials.get({
      publicKey: {
        challenge: crypto.getRandomValues(new Uint8Array(32)),
        allowCredentials: [{ type: "public-key", id: fromBase64Url(credentialId) }],
        userVerification: "required",
        timeout: 60_000,
      },
      signal: controller.signal,
    }).then((credential) => {
      if (active && credential instanceof PublicKeyCredential) finishUnlock();
    }).catch(() => {
      if (active) setError("Passkey cancelled or unavailable. Use your backup code.");
    });
    return () => {
      active = false;
      controller.abort();
      triedPasskey.current = false;
    };
  }, [finishUnlock, open, security?.webauthnCredentialId]);

  async function unlockWithPin() {
    if (!security?.pinSalt || pin.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const pinHash = await hashBackupCode(pin, security.pinSalt);
      if (await verifyPinHash({ pinHash })) {
        finishUnlock();
      } else {
        setPin("");
        setError("That backup code didn’t match. Please try again.");
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not verify the backup code.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader className="items-center text-center">
          <span className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <LockKeyhole className="size-6" />
          </span>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {security?.webauthnCredentialId && <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground"><Fingerprint className="size-4" /> Your device will prompt for a passkey. You can also use your backup code.</p>}
        {error && <Alert variant="destructive"><AlertTitle>Couldn’t unlock</AlertTitle><AlertDescription>{error}</AlertDescription></Alert>}
        {!security ? (
          <p className="text-center text-sm text-muted-foreground">Loading your lock settings…</p>
        ) : security.pinSalt ? (
          <div className="space-y-4">
            <div className="flex justify-center">
              <InputOTP maxLength={6} value={pin} onChange={setPin} pattern="^[0-9]+$">
                <InputOTPGroup className="gap-2">
                  {Array.from({ length: 6 }, (_, index) => (
                    <InputOTPSlot key={index} index={index} className="size-10 rounded-lg border" />
                  ))}
                </InputOTPGroup>
              </InputOTP>
            </div>
            <Button className="w-full" onClick={unlockWithPin} disabled={busy || pin.length !== 6}>
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              Unlock with backup code
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            <Alert><AlertTitle>No backup code is configured</AlertTitle><AlertDescription>Set up an in-app backup code in Account Settings to unlock this space or memory.</AlertDescription></Alert>
            <Button type="button" variant="outline" className="w-full" onClick={() => {
              onOpenChange(false);
              window.dispatchEvent(new Event("replay:open-settings"));
            }}>Open Account Settings</Button>
          </div>
        )}
        <Button type="button" variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>
          Cancel
        </Button>
      </DialogContent>
    </Dialog>
  );
}
