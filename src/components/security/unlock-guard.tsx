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
import { friendlyErrorMessage } from "@/lib/friendly-error";
import { fromBase64Url, hashBackupCode, toBase64Url } from "@/lib/vault-crypto";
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
  const beginPasskeyVerification = useMutation(api.security.beginPasskeyVerification);
  const completePasskeyVerification = useMutation(api.security.completePasskeyVerification);
  const { unlock } = useVault();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const triedPasskey = useRef(false);
  const abortController = useRef<AbortController | null>(null);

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

  const requestPasskey = useCallback(async () => {
    if (!security?.webauthnCredentialId) return;
    if (!window.isSecureContext || !navigator.credentials) {
      setError("Passkeys need a secure browser. Use your six-digit backup code.");
      return;
    }
    const controller = new AbortController();
    abortController.current = controller;
    setBusy(true);
    setError("");
    try {
      const { challenge, credentialId } = await beginPasskeyVerification({
        target: scope,
        origin: window.location.origin,
        rpId: window.location.hostname,
      });
      const credential = await navigator.credentials.get({
        publicKey: {
          challenge: fromBase64Url(challenge),
          allowCredentials: [{ type: "public-key", id: fromBase64Url(credentialId) }],
          userVerification: "required",
          timeout: 60_000,
        },
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      if (
        !(credential instanceof PublicKeyCredential) ||
        !(credential.response instanceof AuthenticatorAssertionResponse)
      ) {
        throw new Error("Your device did not return a passkey verification.");
      }
      const response = credential.response;
      await completePasskeyVerification({
        target: scope,
        passkeyAssertion: {
          credentialId: toBase64Url(credential.rawId),
          clientDataJSON: toBase64Url(response.clientDataJSON),
          authenticatorData: toBase64Url(response.authenticatorData),
          signature: toBase64Url(response.signature),
        },
      });
      if (!controller.signal.aborted) finishUnlock();
    } catch (caught) {
      if (!controller.signal.aborted && !(caught instanceof Error && caught.name === "AbortError")) {
        setError(friendlyErrorMessage(caught, "Passkey verification failed. Use your backup code."));
      }
    } finally {
      setBusy(false);
      if (abortController.current === controller) abortController.current = null;
    }
  }, [
    beginPasskeyVerification,
    completePasskeyVerification,
    finishUnlock,
    scope,
    security?.webauthnCredentialId,
  ]);

  useEffect(() => {
    if (!open) {
      triedPasskey.current = false;
      abortController.current?.abort();
      return;
    }
    const credentialId = security?.webauthnCredentialId;
    if (!credentialId || triedPasskey.current) return;
    triedPasskey.current = true;
    void requestPasskey();
  }, [open, requestPasskey, security?.webauthnCredentialId]);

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
      setError(friendlyErrorMessage(caught, "Could not verify the backup code."));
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
        {error && <Alert variant="destructive" className="min-w-0 max-w-full break-words"><AlertTitle>Couldn’t unlock</AlertTitle><AlertDescription className="max-w-full break-words [overflow-wrap:anywhere]">{error}</AlertDescription></Alert>}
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
