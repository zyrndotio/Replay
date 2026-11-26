"use client";

import { KindeProvider, useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { ConvexProviderWithAuth, ConvexReactClient } from "convex/react";
import { ThemeProvider } from "next-themes";
import { useCallback, useEffect, useRef } from "react";

const convexUrl = process.env.NEXT_PUBLIC_CONVEX_URL;
if (!convexUrl) {
  throw new Error("NEXT_PUBLIC_CONVEX_URL must be set to connect Replay to Convex.");
}

const convex = new ConvexReactClient(convexUrl);

function useKindeConvexAuth() {
  const kinde = useKindeBrowserClient();
  const kindeRef = useRef(kinde);
  useEffect(() => {
    kindeRef.current = kinde;
  }, [kinde]);
  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
      if (forceRefreshToken) {
        await kindeRef.current.refreshData();
      }
      return kindeRef.current.getIdTokenRaw();
    },
    []
  );

  return {
    isLoading: Boolean(kinde.isLoading),
    isAuthenticated: Boolean(kinde.isAuthenticated),
    fetchAccessToken,
  };
}

function ConvexAuthProvider({ children }: { children: React.ReactNode }) {
  return (
    <ConvexProviderWithAuth client={convex} useAuth={useKindeConvexAuth}>
      {children}
    </ConvexProviderWithAuth>
  );
}

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem>
      <KindeProvider>
        <ConvexAuthProvider>{children}</ConvexAuthProvider>
      </KindeProvider>
    </ThemeProvider>
  );
}
