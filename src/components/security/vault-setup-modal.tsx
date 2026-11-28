"use client";

import { api } from "../../../convex/_generated/api";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { Label } from "@/components/ui/label";
import { hashBackupCode, randomSalt, toBase64Url } from "@/lib/vault-crypto";
import { friendlyErrorMessage } from "@/lib/friendly-error";
import { useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Fingerprint, LoaderCircle, ShieldCheck } from "lucide-react";
import { useState } from "react";

export function VaultSetupModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { user } = useKindeBrowserClient();
  const saveSecurity = useMutation(api.security.setupSecurityLock);
  const { isAuthenticated } = useConvexAuth();
  const existingSecurity = useQuery(
    api.security.getMySecurity,
    isAuthenticated ? {} : "skip"
  );
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [credentialOverride, setCredentialOverride] = useState<string | null>(null);
  const [publicKeyOverride, setPublicKeyOverride] = useState<string | null>(null);
  const [algorithmOverride, setAlgorithmOverride] = useState<number | null>(null);
  const [autoLockOverride, setAutoLockOverride] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const credentialId =
    credentialOverride ?? existingSecurity?.webauthnCredentialId ?? undefined;
  const autoLockMinutes =
    autoLockOverride ?? existingSecurity?.autoLockMinutes ?? 5;

  async function registerPasskey() {
    setError("");
    setNotice("");
    if (!window.isSecureContext || !navigator.credentials || !user?.id) {
      setError("Device passkeys need a secure browser context and a signed-in account.");
      return;
    }
    try {
      const credential = await navigator.credentials.create({
        publicKey: {
          challenge: crypto.getRandomValues(new Uint8Array(32)),
          rp: { name: "Replay Journal" },
          user: {
            id: new TextEncoder().encode(user.id),
            name: user.email ?? user.id,
            displayName: user.given_name ?? user.email ?? "Replay member",
          },
          pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
          authenticatorSelection: {
            authenticatorAttachment: "platform",
            residentKey: "preferred",
            userVerification: "required",
          },
          attestation: "none",
          timeout: 60_000,
        },
      });
      if (!(credential instanceof PublicKeyCredential)) {
        throw new Error("Your device did not return a passkey.");
      }
      if (!(credential.response instanceof AuthenticatorAttestationResponse)) {
        throw new Error("Your device did not return passkey setup data.");
      }
      const publicKey = credential.response.getPublicKey();
      const algorithm = credential.response.getPublicKeyAlgorithm();
      if (!publicKey || ![-7, -257].includes(algorithm)) {
        throw new Error("This browser cannot securely verify this passkey. Use the backup code instead.");
      }
      setCredentialOverride(toBase64Url(credential.rawId));
      setPublicKeyOverride(toBase64Url(publicKey));
      setAlgorithmOverride(algorithm);
      setNotice("Device passkey added. Your six-digit backup code is still required.");
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not register this device passkey."));
    }
  }

  async function save() {
    setError("");
    setNotice("");
    if (!/^\d{6}$/.test(pin)) {
      setError("Enter a six-digit backup code.");
      return;
    }
    if (pin !== confirmPin) {
      setError("Those backup codes do not match.");
      return;
    }
    setBusy(true);
    try {
      const salt = randomSalt();
      const pinHash = await hashBackupCode(pin, salt);
      await saveSecurity({
        pinHash,
        pinSalt: salt,
        webauthnCredentialId: credentialId,
        webauthnPublicKey: publicKeyOverride ?? undefined,
        webauthnAlgorithm: algorithmOverride ?? undefined,
        autoLockMinutes,
      });
      setPin("");
      setConfirmPin("");
      setNotice("Your in-app lock is ready. Keep your backup code somewhere safe.");
      onOpenChange(false);
    } catch (caught) {
      setError(friendlyErrorMessage(caught, "Could not save your security settings."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] max-w-lg overflow-y-auto rounded-3xl">
        <DialogHeader>
          <DialogTitle>Set up your cozy vault</DialogTitle>
          <DialogDescription>
            Add an in-app session lock for this browser. Your Kinde login and account MFA remain separate.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-5">
          <div className="space-y-2">
            <Label>Six-digit backup code</Label>
            <InputOTP maxLength={6} value={pin} onChange={setPin} pattern="^[0-9]+$">
              <InputOTPGroup className="gap-2">
                {Array.from({ length: 6 }, (_, index) => (
                  <InputOTPSlot key={index} index={index} className="size-10 rounded-lg border" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          <div className="space-y-2">
            <Label>Confirm backup code</Label>
            <InputOTP maxLength={6} value={confirmPin} onChange={setConfirmPin} pattern="^[0-9]+$">
              <InputOTPGroup className="gap-2">
                {Array.from({ length: 6 }, (_, index) => (
                  <InputOTPSlot key={index} index={index} className="size-10 rounded-lg border" />
                ))}
              </InputOTPGroup>
            </InputOTP>
          </div>
          <div className="space-y-2">
            <Label htmlFor="vault-auto-lock">Auto-lock</Label>
            <select
              id="vault-auto-lock"
              className="h-10 w-full rounded-xl border border-input bg-background px-3 text-sm"
              value={autoLockMinutes}
              onChange={(event) => setAutoLockOverride(Number(event.target.value))}
            >
              <option value={0}>Immediately when the tab is hidden</option>
              <option value={1}>After 1 minute of inactivity</option>
              <option value={5}>After 5 minutes</option>
              <option value={15}>After 15 minutes</option>
            </select>
          </div>
          <div className="rounded-2xl border border-border bg-muted/40 p-4">
            <div className="flex items-start gap-3">
              <Fingerprint className="mt-0.5 size-5 text-primary" />
              <div className="min-w-0 flex-1">
                <p className="font-medium">Device passkey</p>
                <p className="mt-1 text-xs leading-5 text-muted-foreground">
                  Use Face ID, Touch ID, or Windows Hello on this device. The device keeps its private key.
                </p>
                <Button type="button" variant="outline" size="sm" className="mt-3" onClick={registerPasskey}>
                  {credentialId ? <ShieldCheck className="size-4" /> : <Fingerprint className="size-4" />}
                  {credentialId ? "Passkey added" : "Add a device passkey"}
                </Button>
              </div>
            </div>
          </div>
          {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
          {error && <p role="alert" className="max-w-full break-words text-sm text-destructive [overflow-wrap:anywhere]">{error}</p>}
          <div className="flex justify-end gap-2 border-t border-border pt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
            <Button type="button" onClick={save} disabled={busy || pin.length !== 6 || confirmPin.length !== 6}>
              {busy && <LoaderCircle className="size-4 animate-spin" />}
              Save vault settings
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
