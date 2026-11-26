"use client";

import { api } from "../../../convex/_generated/api";
import { useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

type VaultSession = {
  scopes: string[];
  lastActivity: number;
  journalLocked: boolean;
};

type VaultContextValue = {
  isUnlocked: (scope: string) => boolean;
  unlock: (scope: string) => void;
  lockNow: () => void;
  isJournalLocked: boolean;
  canLock: boolean;
  ready: boolean;
};

const VaultContext = createContext<VaultContextValue | null>(null);

function readSession(key: string): VaultSession {
  try {
    const value = window.sessionStorage.getItem(key);
    if (value) return JSON.parse(value) as VaultSession;
  } catch {
    window.sessionStorage.removeItem(key);
  }
  return { scopes: [], lastActivity: Date.now(), journalLocked: false };
}

export function VaultProvider({ children }: { children: React.ReactNode }) {
  const { user } = useKindeBrowserClient();
  const { isAuthenticated } = useConvexAuth();
  const security = useQuery(
    api.security.getMySecurity,
    isAuthenticated ? {} : "skip"
  );
  const key = `replay:vault:${user?.id ?? "account"}`;
  const [session, setSession] = useState<VaultSession>({
    scopes: [],
    lastActivity: 0,
    journalLocked: false,
  });
  const [ready, setReady] = useState(false);
  const sessionRef = useRef(session);
  const autoLockMinutes = security?.autoLockMinutes ?? 5;
  const canLock = Boolean(security?.hasPin || security?.webauthnCredentialId);

  const persist = useCallback(
    (next: VaultSession) => {
      sessionRef.current = next;
      setSession(next);
      window.sessionStorage.setItem(key, JSON.stringify(next));
    },
    [key]
  );
  const lockNow = useCallback(() => {
    persist({
      scopes: [],
      lastActivity: Date.now(),
      journalLocked: true,
    });
  }, [persist]);
  const unlock = useCallback(
    (scope: string) => {
      const current = sessionRef.current;
      persist({
        scopes: [...new Set([...current.scopes, scope])],
        lastActivity: Date.now(),
        journalLocked: scope === "journal" ? false : current.journalLocked,
      });
    },
    [persist]
  );
  const isUnlocked = useCallback(
    (scope: string) => session.scopes.includes(scope),
    [session.scopes]
  );
  const isJournalLocked = session.journalLocked && !session.scopes.includes("journal");

  useEffect(() => {
    const stored = readSession(key);
    const elapsed = Date.now() - stored.lastActivity;
    const expired =
      autoLockMinutes > 0 && elapsed >= autoLockMinutes * 60_000;
    const next = expired
      ? { scopes: [], lastActivity: Date.now(), journalLocked: true }
      : stored;
    let active = true;
    queueMicrotask(() => {
      if (!active) return;
      sessionRef.current = next;
      setSession(next);
      if (expired) window.sessionStorage.setItem(key, JSON.stringify(next));
      setReady(true);
    });
    return () => {
      active = false;
    };
  }, [autoLockMinutes, key]);

  useEffect(() => {
    if (!canLock || !sessionRef.current.scopes.length) return;
    const markActivity = () => {
      if (autoLockMinutes > 0) {
        const current = sessionRef.current;
        const next = { ...current, lastActivity: Date.now() };
        sessionRef.current = next;
        window.sessionStorage.setItem(key, JSON.stringify(next));
      }
    };
    const checkInactivity = () => {
      if (autoLockMinutes === 0) return;
      if (Date.now() - sessionRef.current.lastActivity >= autoLockMinutes * 60_000) {
        lockNow();
      }
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden" && autoLockMinutes === 0) lockNow();
      else checkInactivity();
    };
    const timer = window.setInterval(checkInactivity, 5000);
    window.addEventListener("pointerdown", markActivity);
    window.addEventListener("keydown", markActivity);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("pointerdown", markActivity);
      window.removeEventListener("keydown", markActivity);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [autoLockMinutes, canLock, key, lockNow, session.scopes.length]);

  const value = useMemo(
    () => ({ isUnlocked, unlock, lockNow, isJournalLocked, canLock, ready }),
    [isUnlocked, unlock, lockNow, isJournalLocked, canLock, ready]
  );
  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>;
}

export function useVault() {
  const value = useContext(VaultContext);
  if (!value) throw new Error("useVault must be used within VaultProvider.");
  return value;
}
