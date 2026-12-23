"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { hasSession } from "../auth/session";
import { failureWords } from "../failureWords";
import { showToast } from "../toast";
import type { InsightDoes } from "./insightDoes";
import {
  actedOnInsight,
  adminInsights,
  dismissInsight,
  refreshInsights,
  seenInsight,
  snoozeInsight,
  writtenForHere,
  type AgentInsight,
  type AgentInsights,
  type InsightSubject,
} from "./insights";

/** How long a snooze or dismiss waits before it is sent, which is how long Undo works. */
export const UNDO_MS = 6000;

/** An answer the owner has given that has not been sent yet. */
export type PendingAnswer = { what: "snooze" | "dismiss"; days?: number };

/** What a card folds into: an answer that waits to be sent, or what its button did, in a sentence. */
export type FoldedCard = PendingAnswer | { what: "did"; said: string };

/** `checking` while the owner's list loads, `agent` once it has, `reader` for anyone else or when it cannot load. */
export type AgentInsightsState =
  | { mode: "checking" }
  | { mode: "reader" }
  | { mode: "agent"; data: AgentInsights; fetchedAt: number; busy: boolean };

/**
 * The owner's insights for one surface (docs/AGENT-PLAN.md §38). A visitor has no token, so nothing is requested and
 * the page keeps its reader insights; the same happens if the request fails. `enabled` false holds the request back
 * (the palette asks only while it is open). `drawn` is the list the server already put in the page: nothing is asked for
 * then, unless its times are written for another zone than this browser's.
 */
export function useAgentInsights(surface: string, { subject, enabled = true, drawn }: { subject?: InsightSubject; enabled?: boolean; drawn?: AgentInsights } = {}) {
  // Compared by value: callers build the subject inline, and a new object every render must not refetch.
  const subjectKind = subject?.kind;
  const subjectId = subject?.id;
  const narrowed = useMemo(() => (subjectKind && subjectId ? { kind: subjectKind, id: subjectId } : undefined), [subjectKind, subjectId]);
  const [state, setState] = useState<AgentInsightsState>(() => (drawn ? { mode: "agent", data: drawn, fetchedAt: Date.now(), busy: false } : { mode: "checking" }));

  useEffect(() => {
    if (!enabled || (drawn && writtenForHere(drawn))) return;
    if (!hasSession()) {
      setState({ mode: "reader" });
      return;
    }
    let live = true;
    adminInsights(surface, narrowed).then(
      (data) => live && setState({ mode: "agent", data, fetchedAt: Date.now(), busy: false }),
      () => live && setState({ mode: "reader" }),
    );
    return () => {
      live = false;
    };
  }, [surface, narrowed, enabled, drawn]);

  // A card counts as shown once it is on screen; the engine hears it once per card.
  useEffect(() => {
    if (state.mode !== "agent") return;
    for (const insight of state.data.insights) if (insight.state === "new") void seenInsight(insight.key).catch(() => undefined);
  }, [state]);

  const reload = useCallback(
    async (rerun: boolean) => {
      setState((now) => (now.mode === "agent" ? { ...now, busy: true } : now));
      try {
        const data = await (rerun ? refreshInsights(surface, narrowed) : adminInsights(surface, narrowed));
        setState({ mode: "agent", data, fetchedAt: Date.now(), busy: false });
      } catch {
        setState((now) => (now.mode === "agent" ? { ...now, busy: false } : now));
      }
    },
    [surface, narrowed],
  );

  /** Snooze, dismiss or note an acted-on card, then pull the next-best one into its place. */
  const answer = useCallback(
    async (insight: AgentInsight, what: "snooze" | "dismiss" | "acted", options: { reload?: boolean; days?: number } = {}) => {
      try {
        if (what === "snooze") await snoozeInsight(insight.key, options.days);
        else if (what === "dismiss") await dismissInsight(insight.key);
        else await actedOnInsight(insight.key);
      } catch {
        return;
      }
      if (what !== "acted" && options.reload !== false) await reload(false);
    },
    [reload],
  );

  // A snooze or dismiss folds the card at once and is sent after `UNDO_MS`, so Undo is a cancel and the engine never
  // has to take an answer back. Leaving the page sends whatever is still waiting.
  const [pending, setPending] = useState<Record<string, FoldedCard>>({});
  const held = useRef(new Map<string, { timer: number; insight: AgentInsight; choice: PendingAnswer }>());

  const settle = useCallback(
    async (key: string) => {
      const entry = held.current.get(key);
      if (!entry) return;
      held.current.delete(key);
      await answer(entry.insight, entry.choice.what, { days: entry.choice.days });
      setPending(({ [key]: _sent, ...rest }) => rest);
    },
    [answer],
  );

  const defer = useCallback(
    (insight: AgentInsight, what: PendingAnswer["what"], days?: number) => {
      const choice: PendingAnswer = { what, days };
      setPending((now) => ({ ...now, [insight.key]: choice }));
      held.current.set(insight.key, { timer: window.setTimeout(() => void settle(insight.key), UNDO_MS), insight, choice });
    },
    [settle],
  );

  /** The ways back from what cards have done here, by card. */
  const back = useRef(new Map<string, () => Promise<unknown>>());

  /** Does what a card offers without leaving the page (`insightDoes`), and folds the card into what was done. */
  const act = useCallback(
    async (insight: AgentInsight, does: InsightDoes) => {
      try {
        const done = await does();
        back.current.set(insight.key, done.undo);
        setPending((now) => ({ ...now, [insight.key]: { what: "did", said: done.said } }));
        void answer(insight, "acted");
      } catch (error) {
        showToast({ tone: "error", text: "That did not work", detail: failureWords(error, "Try again in a moment.") });
      }
    },
    [answer],
  );

  const undo = useCallback((key: string) => {
    const revert = back.current.get(key);
    if (revert) {
      revert().then(
        () => {
          back.current.delete(key);
          setPending(({ [key]: _reverted, ...rest }) => rest);
        },
        (error: unknown) => showToast({ tone: "error", text: "Couldn’t undo that", detail: failureWords(error, "Try again in a moment.") }),
      );
      return;
    }
    const entry = held.current.get(key);
    if (entry) window.clearTimeout(entry.timer);
    held.current.delete(key);
    setPending(({ [key]: _undone, ...rest }) => rest);
  }, []);

  useEffect(() => {
    const waiting = held.current;
    return () => {
      for (const [key, entry] of waiting) {
        window.clearTimeout(entry.timer);
        void (entry.choice.what === "snooze" ? snoozeInsight(key, entry.choice.days) : dismissInsight(key)).catch(() => undefined);
      }
      waiting.clear();
    };
  }, []);

  return { state, reload, answer, act, pending, defer, undo };
}
