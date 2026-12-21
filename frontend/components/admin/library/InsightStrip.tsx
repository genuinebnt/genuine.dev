"use client";

import type { CSSProperties } from "react";
import { InsightActions, InsightFolded } from "../InsightActions";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import type { AgentInsight } from "../../../lib/admin/insights";

const SEVERITY_COLOR: Record<AgentInsight["severity"], string> = { note: "var(--acc)", warn: "var(--warn)", act: "var(--bad)" };

/**
 * The admin home strip (docs/redesign `Refresh38` F): operations and site health from the engine's `home` surface,
 * which never repeats the Library card. It is not drawn while there is nothing to point out.
 */
export default function InsightStrip() {
  const { state, answer, pending, defer, undo } = useAgentInsights("home");
  if (state.mode !== "agent" || state.data.insights.length === 0) return null;
  return (
    <section className="lb-strip" data-tile="insight-strip" aria-label="Needs a look">
      <span className="lb-strip-lab">Needs a look</span>
      <ul>
        {state.data.insights.map((insight) => (
          <li key={insight.key} style={{ "--c": SEVERITY_COLOR[insight.severity] } as CSSProperties}>
            {pending[insight.key] ? (
              <InsightFolded what={pending[insight.key].what} days={pending[insight.key].days} onUndo={() => undo(insight.key)} />
            ) : (
              <>
                <i aria-hidden="true" />
                <b>{insight.headline}</b>
                <InsightActions
                  insight={insight}
                  onAct={() => void answer(insight, "acted")}
                  onSnooze={(days) => defer(insight, "snooze", days)}
                  onDismiss={() => defer(insight, "dismiss")}
                />
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
