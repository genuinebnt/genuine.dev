"use client";

import { useCallback, useEffect, useState } from "react";
import { getToken } from "../auth/session";
import {
  actedOnInsight,
  adminInsights,
  dismissInsight,
  refreshInsights,
  seenInsight,
  snoozeInsight,
  type AgentInsight,
  type AgentInsights,
} from "./insights";

/** `checking` while the owner's list loads, `agent` once it has, `reader` for anyone else or when it cannot load. */
export type AgentInsightsState =
  | { mode: "checking" }
  | { mode: "reader" }
  | { mode: "agent"; data: AgentInsights; fetchedAt: number; busy: boolean };

/**
 * The owner's insights for one surface (docs/AGENT-PLAN.md §38). A visitor has no token, so nothing is requested and
 * the page keeps its reader insights; the same happens if the request fails.
 */
export function useAgentInsights(surface: string) {
  const [state, setState] = useState<AgentInsightsState>({ mode: "checking" });

  useEffect(() => {
    if (!getToken()) {
      setState({ mode: "reader" });
      return;
    }
    let live = true;
    adminInsights(surface).then(
      (data) => live && setState({ mode: "agent", data, fetchedAt: Date.now(), busy: false }),
      () => live && setState({ mode: "reader" }),
    );
    return () => {
      live = false;
    };
  }, [surface]);

  // A card counts as shown once it is on screen; the engine hears it once per card.
  useEffect(() => {
    if (state.mode !== "agent") return;
    for (const insight of state.data.insights) if (insight.state === "new") void seenInsight(insight.key).catch(() => undefined);
  }, [state]);

  const reload = useCallback(
    async (rerun: boolean) => {
      setState((now) => (now.mode === "agent" ? { ...now, busy: true } : now));
      try {
        const data = await (rerun ? refreshInsights(surface) : adminInsights(surface));
        setState({ mode: "agent", data, fetchedAt: Date.now(), busy: false });
      } catch {
        setState((now) => (now.mode === "agent" ? { ...now, busy: false } : now));
      }
    },
    [surface],
  );

  /** Snooze, dismiss or note an acted-on card, then pull the next-best one into its place. */
  const answer = useCallback(
    async (insight: AgentInsight, what: "snooze" | "dismiss" | "acted", options: { reload?: boolean } = {}) => {
      try {
        if (what === "snooze") await snoozeInsight(insight.key);
        else if (what === "dismiss") await dismissInsight(insight.key);
        else await actedOnInsight(insight.key);
      } catch {
        return;
      }
      if (what !== "acted" && options.reload !== false) await reload(false);
    },
    [reload],
  );

  return { state, reload, answer };
}
