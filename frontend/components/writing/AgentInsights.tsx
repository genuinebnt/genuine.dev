"use client";

import { useEffect, useState } from "react";
import { detectorLabel, factValue, updatedAgo, type AgentInsight, type AgentInsights } from "../../lib/admin/insights";
import type { PendingAnswer } from "../../lib/admin/useAgentInsights";
import { InsightActions, InsightFolded } from "../admin/InsightActions";

const QUIET_COPY = {
  not_enough_data: ["Not enough data yet", "A publishing rhythm needs at least 5 published posts to measure against."],
  nothing: ["Nothing to point out", "Everything the checks look at is fine right now."],
} as const;

/** The cards, or the line that says why there are none. */
export function AgentInsightCards({
  data,
  pending,
  onAct,
  onDefer,
  onUndo,
}: {
  data: AgentInsights;
  /** Answers given but not sent yet; their cards are folded to one line with Undo. */
  pending: Record<string, PendingAnswer>;
  onAct: (insight: AgentInsight) => void;
  onDefer: (insight: AgentInsight, what: PendingAnswer["what"], days?: number) => void;
  onUndo: (key: string) => void;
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
        const folded = pending[insight.key];
        if (folded) return <InsightFolded key={insight.key} what={folded.what} days={folded.days} onUndo={() => onUndo(insight.key)} />;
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
            <InsightActions
              insight={insight}
              why={showingWhy}
              onWhy={() => setFlipped(showingWhy ? null : insight.key)}
              onAct={() => onAct(insight)}
              onSnooze={(days) => onDefer(insight, "snooze", days)}
              onDismiss={() => onDefer(insight, "dismiss")}
            />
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
