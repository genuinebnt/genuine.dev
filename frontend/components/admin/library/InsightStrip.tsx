"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import IconButton from "../../ui/IconButton";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import type { AgentInsight } from "../../../lib/admin/insights";

const SEVERITY_COLOR: Record<AgentInsight["severity"], string> = { note: "var(--acc)", warn: "var(--warn)", act: "var(--bad)" };

/**
 * The admin home strip (docs/redesign `Refresh38` F): operations and site health from the engine's `home` surface,
 * which never repeats the Library card. It is not drawn while there is nothing to point out.
 */
export default function InsightStrip() {
  const { state, answer } = useAgentInsights("home");
  if (state.mode !== "agent" || state.data.insights.length === 0) return null;
  return (
    <section className="lb-strip" data-tile="insight-strip" aria-label="Needs a look">
      <span className="lb-strip-lab">Needs a look</span>
      <ul>
        {state.data.insights.map((insight) => (
          <li key={insight.key} style={{ "--c": SEVERITY_COLOR[insight.severity] } as CSSProperties}>
            <i aria-hidden="true" />
            <b>{insight.headline}</b>
            {insight.action && (
              <Link href={insight.action.href} onClick={() => void answer(insight, "acted")}>
                {insight.action.label} →
              </Link>
            )}
            <IconButton size="sm" label="Snooze for 14 days" onClick={() => void answer(insight, "snooze")}>
              <span aria-hidden="true">⋯</span>
            </IconButton>
            <IconButton size="sm" label="Dismiss" onClick={() => void answer(insight, "dismiss")}>
              <span aria-hidden="true">✕</span>
            </IconButton>
          </li>
        ))}
      </ul>
    </section>
  );
}
