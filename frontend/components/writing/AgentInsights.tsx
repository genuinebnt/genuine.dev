"use client";

import { useEffect, useState } from "react";
import { detectorLabel, GOOD_TO_KNOW, updatedAgo, type AgentInsight, type AgentInsights } from "../../lib/admin/insights";
import type { FoldedCard, PendingAnswer } from "../../lib/admin/useAgentInsights";
import { InsightActions, InsightFolded } from "../admin/InsightActions";
import { InsightFacts } from "../admin/InsightFacts";

const QUIET_COPY = {
  not_enough_data: ["Not enough data yet", "A publishing rhythm needs at least 5 published posts to measure against."],
  nothing: ["Nothing to point out", "Everything the checks look at is fine right now."],
} as const;

/**
 * The cards, or the line that says why there are none. A card can be set aside only while another waits to take its place,
 * so three stay (owner, 2026-12-24: "Last 3 should be non dismissable").
 */
export function AgentInsightCards({
  data,
  pending,
  onAct,
  onDefer,
  onUndo,
}: {
  data: AgentInsights;
  /** Answers given but not sent yet; their cards are folded to one line with Undo. */
  pending: Record<string, FoldedCard>;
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
  const canSetAside = data.spare > Object.keys(pending).length;
  return (
    <div className="wri-ins-grid">
      {data.insights.map((insight) => {
        const showingWhy = flipped === insight.key;
        const folded = pending[insight.key];
        if (folded) return <InsightFolded key={insight.key} folded={folded} onUndo={() => onUndo(insight.key)} />;
        return (
          <article key={insight.key} className={`wri-ins-card ${insight.severity}`}>
            <span className="kind">
              <i aria-hidden="true" />
              {detectorLabel(insight.detector)}
              <em>{showingWhy ? "Why" : insight.severity === "calm" ? GOOD_TO_KNOW : insight.state}</em>
            </span>
            <b>{insight.headline}</b>
            {showingWhy ? (
              <InsightFacts facts={insight.facts}>
                {insight.phrased && <dd>Reworded by the assistant; every number was checked against these facts.</dd>}
              </InsightFacts>
            ) : (
              <span className="why">{insight.body}</span>
            )}
            <InsightActions
              insight={insight}
              why={showingWhy}
              onWhy={() => setFlipped(showingWhy ? null : insight.key)}
              onAct={() => onAct(insight)}
              onSnooze={canSetAside ? (days) => onDefer(insight, "snooze", days) : undefined}
              onDismiss={canSetAside ? () => onDefer(insight, "dismiss") : undefined}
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
