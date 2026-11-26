"use client";

import type { Id } from "../../../convex/_generated/dataModel";
import { api } from "../../../convex/_generated/api";
import { useKindeBrowserClient } from "@kinde-oss/kinde-auth-nextjs";
import { useConvexAuth, useQuery } from "convex/react";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";

export type UserSpace = {
  _id: Id<"spaces">;
  name: string;
  ownerId: string;
  inviteCode: string;
  isLocked?: boolean;
  createdAt: number;
  role: string;
  memberCount: number;
  members: { userId: string; displayName: string; role: string }[];
};

type SpaceContextValue = {
  spaces: UserSpace[];
  spacesLoaded: boolean;
  activeSpace: UserSpace | null;
  activeSpaceId: Id<"spaces"> | null;
  selectSpace: (spaceId: Id<"spaces"> | null) => void;
};

const SpaceContext = createContext<SpaceContextValue | null>(null);

export function SpaceProvider({ children }: { children: React.ReactNode }) {
  const { user } = useKindeBrowserClient();
  const { isAuthenticated } = useConvexAuth();
  const spacesQuery = useQuery(
    api.spaces.getUserSpaces,
    isAuthenticated ? {} : "skip"
  );
  const spaces = useMemo(() => spacesQuery ?? [], [spacesQuery]);
  const [activeSpaceId, setActiveSpaceId] = useState<Id<"spaces"> | null>(null);
  const storageKey = `replay:active-space:${user?.id ?? "account"}`;

  useEffect(() => {
    if (spacesQuery === undefined) return;
    const storedId = window.localStorage.getItem(storageKey);
    const activeId =
      storedId && spaces.some((space) => space._id === storedId)
        ? (storedId as Id<"spaces">)
        : null;
    let active = true;
    queueMicrotask(() => {
      if (active) setActiveSpaceId(activeId);
    });
    return () => {
      active = false;
    };
  }, [spacesQuery, spaces, storageKey]);

  const selectSpace = useCallback(
    (spaceId: Id<"spaces"> | null) => {
      if (spaceId && !spaces.some((space) => space._id === spaceId)) return;
      setActiveSpaceId(spaceId);
      if (spaceId) window.localStorage.setItem(storageKey, spaceId);
      else window.localStorage.removeItem(storageKey);
    },
    [spaces, storageKey]
  );
  const activeSpace = spaces.find((space) => space._id === activeSpaceId) ?? null;
  const value = useMemo(
    () => ({
      spaces,
      spacesLoaded: spacesQuery !== undefined,
      activeSpace,
      activeSpaceId,
      selectSpace,
    }),
    [spaces, spacesQuery, activeSpace, activeSpaceId, selectSpace]
  );

  return <SpaceContext.Provider value={value}>{children}</SpaceContext.Provider>;
}

export function useSpaceContext() {
  const value = useContext(SpaceContext);
  if (!value) throw new Error("useSpaceContext must be used within SpaceProvider.");
  return value;
}
