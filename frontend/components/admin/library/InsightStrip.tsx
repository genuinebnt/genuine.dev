"use client";

import type { CSSProperties } from "react";
import { InsightActions, InsightFolded } from "../InsightActions";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import type { AgentInsight } from "../../../lib/admin/insights";

const SEVERITY_COLOR: Record<AgentInsight["severity"], string> = { note: "var(--acc)", warn: "var(--warn)", act: "var(--bad)" };

/**
 * The admin home strip (docs/redesign `Refresh38` F): operations and site health from the engine's `home` surface,
 * which never repeats the Library card. It is not drawn while there is nothing to point out. A phone gets it as one
 * line that opens in place, so the documents start on the first screen.
 */
export default function InsightStrip({ folded = false }: { folded?: boolean }) {
  const insights = useAgentInsights("home");
  if (insights.state.mode !== "agent" || insights.state.data.insights.length === 0) return null;
  const list = insights.state.data.insights;
  if (folded) {
    return (
      <details className="lb-strip fold" data-tile="insight-strip">
        <summary style={{ "--c": SEVERITY_COLOR[list[0].severity] } as CSSProperties}>
          <i aria-hidden="true" />
          <b>
            {list.length} {list.length === 1 ? "needs" : "need"} a look
          </b>
          <span>{list[0].headline}</span>
        </summary>
        <InsightItems list={list} insights={insights} />
      </details>
    );
  }
  return (
    <section className="lb-strip" data-tile="insight-strip" aria-label="Needs a look">
      <span className="lb-strip-lab">Needs a look</span>
      <InsightItems list={list} insights={insights} />
    </section>
  );
}

function InsightItems({ list, insights: { answer, act, pending, defer, undo } }: { list: AgentInsight[]; insights: ReturnType<typeof useAgentInsights> }) {
  return (
    <ul>
      {list.map((insight) => (
        <li key={insight.key} style={{ "--c": SEVERITY_COLOR[insight.severity] } as CSSProperties}>
          {pending[insight.key] ? (
            <InsightFolded folded={pending[insight.key]} onUndo={() => undo(insight.key)} />
          ) : (
            <>
              <i aria-hidden="true" />
              <b>{insight.headline}</b>
              <InsightActions
                insight={insight}
                onAct={() => void answer(insight, "acted")}
                onDo={(does) => act(insight, does)}
                onSnooze={(days) => defer(insight, "snooze", days)}
                onDismiss={() => defer(insight, "dismiss")}
              />
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
