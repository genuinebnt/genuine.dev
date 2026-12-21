"use client";

import { useState } from "react";
import { factValue } from "../../../lib/admin/insights";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import { InsightActions, InsightFolded } from "../InsightActions";

/**
 * The analytics insights as one line each above the Visitors chart (AGENT-PLAN §38, board 38 H): what changed, the source
 * the numbers support, and the same Why, Snooze, Dismiss and assistant buttons as every card. Quiet when there is nothing.
 * The page owns the hook, so the chart can mark the same days.
 */
export function InsightChips({ insights: loaded }: { insights: ReturnType<typeof useAgentInsights> }) {
  const { state, answer, pending, defer, undo } = loaded;
  const [flipped, setFlipped] = useState<string | null>(null);
  if (state.mode !== "agent") return null;
  const insights = state.data.insights;
  if (insights.length === 0) return null;
  return (
    <div className="ax-chips">
      {insights.map((insight) => {
        const folded = pending[insight.key];
        if (folded) return <InsightFolded key={insight.key} what={folded.what} days={folded.days} onUndo={() => undo(insight.key)} />;
        const showingWhy = flipped === insight.key;
        return (
          <div key={insight.key} className={`ax-chip ${insight.severity}`}>
            <div className="what">
              <i aria-hidden="true" />
              <span>
                <b>{insight.headline}</b> {insight.body}
              </span>
            </div>
            {showingWhy && (
              <dl className="why-facts">
                {insight.facts.map((fact) => (
                  <div key={fact.name}>
                    <dt>
                      {fact.name} = {factValue(fact.value)}
                    </dt>
                    <dd>{fact.source}</dd>
                  </div>
                ))}
              </dl>
            )}
            <InsightActions
              insight={insight}
              why={showingWhy}
              onWhy={() => setFlipped(showingWhy ? null : insight.key)}
              onAct={() => void answer(insight, "acted")}
              onSnooze={(days) => defer(insight, "snooze", days)}
              onDismiss={() => defer(insight, "dismiss")}
            />
          </div>
        );
      })}
    </div>
  );
}
