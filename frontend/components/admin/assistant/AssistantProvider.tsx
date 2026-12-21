"use client";

import { createContext, useContext, type ReactNode } from "react";
import { useAssistant } from "./useAssistant";

type Thread = ReturnType<typeof useAssistant>;

const ThreadContext = createContext<Thread | null>(null);

/**
 * Holds the one assistant thread above every page, public and admin, so the Assistant page and the docked panel show the same
 * conversation and a run keeps going while the owner moves between pages (docs/AGENT-PLAN.md §52: one thread, three ways in).
 */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const thread = useAssistant();
  return <ThreadContext.Provider value={thread}>{children}</ThreadContext.Provider>;
}

/** The shared thread. Only valid under {@link AssistantProvider}, which the root layout mounts. */
export function useAssistantThread(): Thread {
  const thread = useContext(ThreadContext);
  if (!thread) throw new Error("useAssistantThread needs an AssistantProvider above it");
  return thread;
}
