"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  actedOnInsight,
  adminInsights,
  detectorLabel,
  dismissInsight,
  factValue,
  refreshInsights,
  seenInsight,
  snoozeInsight,
  updatedAgo,
  type AgentInsight,
  type AgentInsights,
} from "../../lib/admin/insights";
import { getToken } from "../../lib/auth/session";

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
    async (insight: AgentInsight, what: "snooze" | "dismiss" | "acted") => {
      try {
        if (what === "snooze") await snoozeInsight(insight.key);
        else if (what === "dismiss") await dismissInsight(insight.key);
        else await actedOnInsight(insight.key);
      } catch {
        return;
      }
      if (what !== "acted") await reload(false);
    },
    [reload],
  );

  return { state, reload, answer };
}

const QUIET_COPY = {
  not_enough_data: ["Not enough data yet", "A publishing rhythm needs at least 5 published posts to measure against."],
  nothing: ["Nothing to point out", "Everything the checks look at is fine right now."],
} as const;

/** The cards, or the line that says why there are none. */
export function AgentInsightCards({
  data,
  onAnswer,
}: {
  data: AgentInsights;
  onAnswer: (insight: AgentInsight, what: "snooze" | "dismiss" | "acted") => void;
}) {
  const [flipped, setFlipped] = useState<string | null>(null);
  if (data.insights.length === 0) {
    const [title, why] = QUIET_COPY[data.quiet ?? "nothing"];
    return (
      <p className="wri-ins-none">
        <b>{title}.</b> {why}
      </p>
    );
  }
  return (
    <div className="wri-ins-grid">
      {data.insights.map((insight) => {
        const showingWhy = flipped === insight.key;
        return (
          <article key={insight.key} className={`wri-ins-card ${insight.severity}`}>
            <span className="kind">
              <i aria-hidden="true" />
              {detectorLabel(insight.detector)}
              <em>{showingWhy ? "Why" : insight.state}</em>
            </span>
            <b>{insight.headline}</b>
            {showingWhy ? (
              <dl className="why-facts">
                {insight.facts.map((fact) => (
                  <div key={fact.name}>
                    <dt>
                      {fact.name} = {factValue(fact.value)}
                    </dt>
                    <dd>{fact.source}</dd>
                  </div>
                ))}
                {insight.phrased && <dd>Reworded by the assistant; every number was checked against these facts.</dd>}
              </dl>
            ) : (
              <span className="why">{insight.body}</span>
            )}
            <span className="acts">
              {insight.action && (
                <Link className="go" href={insight.action.href} onClick={() => onAnswer(insight, "acted")}>
                  {insight.action.label} →
                </Link>
              )}
              <button type="button" className="mini first" onClick={() => setFlipped(showingWhy ? null : insight.key)}>
                {showingWhy ? "Back" : "Why"}
              </button>
              <button type="button" className="mini" onClick={() => onAnswer(insight, "snooze")}>
                Snooze
              </button>
              <button type="button" className="mini" onClick={() => onAnswer(insight, "dismiss")}>
                Dismiss
              </button>
            </span>
          </article>
        );
      })}
    </div>
  );
}

/** "Updated 6 min ago · Refresh", the panel's caption in the owner's view. */
export function AgentCaption({ fetchedAt, busy, onRefresh }: { fetchedAt: number; busy: boolean; onRefresh: () => void }) {
  const [now, setNow] = useState(fetchedAt);
  useEffect(() => {
    setNow(Date.now());
    const timer = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, [fetchedAt]);
  return (
    <span className="wri-cap">
      Updated {updatedAgo(fetchedAt, now)} ·{" "}
      <button type="button" className="wri-refresh" disabled={busy} onClick={onRefresh}>
        {busy ? "Checking…" : "Refresh"}
      </button>
    </span>
  );
}
