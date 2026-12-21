"use client";

import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useSilence } from "../../../hooks/useSilence";
import { emptyView } from "../../../lib/agent/reducer";
import { tabState } from "../../../lib/agent/stall";
import { tabTitleKeeper } from "../../../lib/tabTitle";
import { useAssistant } from "./useAssistant";

type Thread = ReturnType<typeof useAssistant>;

const ThreadContext = createContext<Thread | null>(null);

/**
 * Holds the one assistant thread above every page, public and admin, so the Assistant page and the docked panel show the same
 * conversation and a run keeps going while the owner moves between pages (docs/AGENT-PLAN.md §52: one thread, three ways in).
 */
export function AssistantProvider({ children }: { children: ReactNode }) {
  const thread = useAssistant();
  const last = thread.turns.findLast((turn) => turn.role === "bot");
  const view = last?.role === "bot" ? last.view : emptyView;
  const state = tabState(view, useSilence(view));
  // The tab says what the run is doing, so the owner can leave the page and still see it (board "Alive, never stuck").
  useEffect(() => {
    tabTitleKeeper().setPrefix(state, "assistant");
    return () => tabTitleKeeper().setPrefix(null, "assistant");
  }, [state]);
  return <ThreadContext.Provider value={thread}>{children}</ThreadContext.Provider>;
}

/** The shared thread. Only valid under {@link AssistantProvider}, which the root layout mounts. */
export function useAssistantThread(): Thread {
  const thread = useContext(ThreadContext);
  if (!thread) throw new Error("useAssistantThread needs an AssistantProvider above it");
  return thread;
}
