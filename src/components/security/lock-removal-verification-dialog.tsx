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
import type { LockVerificationProof } from "@/lib/security-types";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Fingerprint, LoaderCircle, LockKeyhole } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

export function LockRemovalVerificationDialog({
  open,
  target,
  title,
  onOpenChange,
  onVerified,
}: {
  open: boolean;
  target: string;
  title: string;
  onOpenChange: (open: boolean) => void;
  onVerified: (proof: LockVerificationProof) => Promise<void>;
}) {
  const { isAuthenticated } = useConvexAuth();
  const security = useQuery(
    api.security.getMySecurity,
    isAuthenticated ? {} : "skip"
  );
  const beginPasskeyVerification = useMutation(
    api.security.beginPasskeyVerification
  );
  const verifyPinHash = useMutation(api.security.verifyPinHash);
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const passkeyAttempted = useRef(false);
  const abortController = useRef<AbortController | null>(null);
  const callbacks = useRef({ onOpenChange, onVerified });

  useEffect(() => {
    callbacks.current = { onOpenChange, onVerified };
  }, [onOpenChange, onVerified]);

  const requestPasskey = useCallback(async () => {
    const credentialId = security?.webauthnCredentialId;
    if (!credentialId) return;
    if (!window.isSecureContext || !navigator.credentials) {
      setError("Passkeys need a secure browser. Use your six-digit backup code.");
      return;
    }

    const controller = new AbortController();
    abortController.current = controller;
    setBusy(true);
    setError("");
    try {
      const { challenge, credentialId: allowedCredentialId } =
        await beginPasskeyVerification({
          target,
          origin: window.location.origin,
          rpId: window.location.hostname,
        });
      const credential = await navigator.credentials.get({
        publicKey: {
          challenge: fromBase64Url(challenge),
          allowCredentials: [
            {
              type: "public-key",
              id: fromBase64Url(allowedCredentialId),
            },
          ],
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
      await callbacks.current.onVerified({
        passkeyAssertion: {
          credentialId: toBase64Url(credential.rawId),
          clientDataJSON: toBase64Url(response.clientDataJSON),
          authenticatorData: toBase64Url(response.authenticatorData),
          signature: toBase64Url(response.signature),
        },
      });
      callbacks.current.onOpenChange(false);
      setPin("");
    } catch (caught) {
      if (
        !controller.signal.aborted &&
        !(caught instanceof Error && caught.name === "AbortError")
      ) {
        setError(friendlyErrorMessage(caught, "Passkey verification failed. Use your backup code."));
      }
    } finally {
      setBusy(false);
      if (abortController.current === controller) {
        abortController.current = null;
      }
    }
  }, [beginPasskeyVerification, security?.webauthnCredentialId, target]);

  useEffect(() => {
    if (!open) {
      passkeyAttempted.current = false;
      abortController.current?.abort();
      return;
    }
    if (!security?.webauthnCredentialId || passkeyAttempted.current) return;
    passkeyAttempted.current = true;
    void requestPasskey();
  }, [open, requestPasskey, security?.webauthnCredentialId]);

  async function verifyWithPin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!security?.pinSalt || pin.length !== 6) return;
    setBusy(true);
    setError("");
    try {
      const pinHash = await hashBackupCode(pin, security.pinSalt);
      if (!(await verifyPinHash({ pinHash }))) {
        setPin("");
        throw new Error("That backup code didn’t match. Please try again.");
      }
      await callbacks.current.onVerified({ pinHash });
      callbacks.current.onOpenChange(false);
      setPin("");
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not verify the backup code."));
    } finally {
      setBusy(false);
    }
  }

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen) {
      abortController.current?.abort();
      passkeyAttempted.current = false;
      setPin("");
      setError("");
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="max-w-sm rounded-3xl">
        <DialogHeader className="items-center text-center">
          <span className="mb-2 flex size-12 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <LockKeyhole className="size-6" />
          </span>
          <DialogTitle>Verify to continue</DialogTitle>
          <DialogDescription>
            Confirm it’s you before {title.toLowerCase()}.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <Alert variant="destructive" className="min-w-0 max-w-full break-words">
            <AlertTitle>Couldn’t verify</AlertTitle>
            <AlertDescription className="max-w-full break-words [overflow-wrap:anywhere]">{error}</AlertDescription>
          </Alert>
        )}
        {security === undefined ? (
          <p className="text-center text-sm text-muted-foreground">
            Loading your security settings…
          </p>
        ) : security && (security.webauthnCredentialId || security.pinSalt) ? (
          <div className="space-y-5">
            {security.webauthnCredentialId && (
              <div className="space-y-2">
                <Button
                  type="button"
                  variant="outline"
                  className="w-full"
                  onClick={() => {
                    passkeyAttempted.current = true;
                    void requestPasskey();
                  }}
                  disabled={busy}
                >
                  {busy ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Fingerprint className="size-4" />
                  )}
                  {busy ? "Check your device…" : "Try device passkey"}
                </Button>
                <p className="text-center text-xs text-muted-foreground">
                  Face ID, Touch ID, or Windows Hello
                </p>
              </div>
            )}
            {security.pinSalt && (
              <form onSubmit={verifyWithPin} className="space-y-3">
                <p className="text-center text-sm font-medium">
                  Or enter your six-digit backup code
                </p>
                <div className="flex justify-center">
                  <InputOTP
                    maxLength={6}
                    value={pin}
                    onChange={setPin}
                    pattern="^[0-9]+$"
                    disabled={busy}
                  >
                    <InputOTPGroup className="gap-2">
                      {Array.from({ length: 6 }, (_, index) => (
                        <InputOTPSlot
                          key={index}
                          index={index}
                          className="size-10 rounded-lg border"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                <Button
                  type="submit"
                  className="w-full"
                  disabled={busy || pin.length !== 6}
                >
                  {busy && <LoaderCircle className="size-4 animate-spin" />}
                  Verify and continue
                </Button>
              </form>
            )}
          </div>
        ) : (
          <Alert>
            <AlertTitle>No verification method is set up</AlertTitle>
            <AlertDescription>
              Add a device passkey or backup code in Account Settings before
              removing this lock.
            </AlertDescription>
          </Alert>
        )}
        <Button
          type="button"
          variant="ghost"
          className="w-full"
          onClick={() => changeOpen(false)}
        >
          Cancel
        </Button>
      </DialogContent>
    </Dialog>
  );
}
