"use client";

import { useState } from "react";
import { factValue, headlineSentence } from "../../lib/admin/insights";
import type { useAgentInsights } from "../../lib/admin/useAgentInsights";
import { InsightActions, InsightFolded } from "./InsightActions";

/**
 * Insights as one line each (AGENT-PLAN §38, board 38 H and J): what changed, what the numbers support, and the same
 * Why, Snooze, Dismiss and assistant buttons as every card. Quiet when there is nothing. The page owns the hook, so it
 * can also use the same insights elsewhere, as the analytics chart does to mark days.
 */
export function InsightLines({ insights: loaded, most }: { insights: ReturnType<typeof useAgentInsights>; /** Shows only the first of them. */ most?: number }) {
  const { state, answer, act, pending, defer, undo } = loaded;
  const [flipped, setFlipped] = useState<string | null>(null);
  if (state.mode !== "agent") return null;
  const insights = state.data.insights.slice(0, most);
  if (insights.length === 0) return null;
  return (
    <div className="ins-lines">
      {insights.map((insight) => {
        const folded = pending[insight.key];
        if (folded) return <InsightFolded key={insight.key} folded={folded} onUndo={() => undo(insight.key)} />;
        const showingWhy = flipped === insight.key;
        return (
          <div key={insight.key} className={`ins-line ${insight.severity}`}>
            <div className="what">
              <i aria-hidden="true" />
              <span>
                <b>{headlineSentence(insight.headline)}</b> {insight.body}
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
              onDo={(does) => act(insight, does)}
              onSnooze={(days) => defer(insight, "snooze", days)}
              onDismiss={() => defer(insight, "dismiss")}
            />
          </div>
        );
      })}
    </div>
  );
}
