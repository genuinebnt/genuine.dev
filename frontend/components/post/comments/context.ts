"use client";

import { createContext, useContext } from "react";
import type { Person } from "@/lib/discussions";

export type DiscussionContextValue = {
  /** The signed-in reader, `null` when signed out. */
  viewer: Person | null;
  /** Locked on GitHub: nothing more can be written. */
  locked: boolean;
  /** Where signing in goes, and comes back from. */
  signIn: string;
  /** Runs a write, then shows the thread as GitHub now has it. Resolves with what went wrong, or `null`. */
  act: (write: () => Promise<void>) => Promise<string | null>;
};

export const DiscussionContext = createContext<DiscussionContextValue | null>(null);

export function useDiscussion(): DiscussionContextValue {
  const context = useContext(DiscussionContext);
  if (!context) throw new Error("useDiscussion needs a <PostDiscussion> above it");
  return context;
}
