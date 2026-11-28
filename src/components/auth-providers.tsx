"use client";

import { KindeProvider, useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { ConvexProviderWithAuth } from "convex/react";
import { useCallback, useEffect, useRef } from "react";
import { convex } from "@/lib/convex-client";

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

export function AuthProviders({ children }: { children: React.ReactNode }) {
  return (
    <KindeProvider>
      <ConvexProviderWithAuth client={convex} useAuth={useKindeConvexAuth}>
        {children}
      </ConvexProviderWithAuth>
    </KindeProvider>
  );
}
