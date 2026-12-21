"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { detectorLabel, factValue, updatedAgo, type AgentInsight, type AgentInsights } from "../../lib/admin/insights";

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
