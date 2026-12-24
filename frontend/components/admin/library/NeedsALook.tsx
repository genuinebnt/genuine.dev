"use client";

import { startTransition, useState, type CSSProperties, type ReactNode } from "react";
import { useRoomWidth } from "../../../hooks/useRoomWidth";
import { healthArea, healthRow, type AgentInsight, type HealthArea } from "../../../lib/admin/insights";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import { plural } from "../../../lib/plural";
import Reflow from "../../motion/Reflow";
import { InsightActions, InsightFolded } from "../InsightActions";

const SEVERITY_COLOR: Record<AgentInsight["severity"], string> = { calm: "var(--vio)", note: "var(--fnc)", warn: "var(--warn)", act: "var(--bad)" };

const AREA_ICONS: Record<HealthArea, ReactNode> = {
  Backup: <path d="M2 3h12v3H2zM3 6v7h10V6M6.5 8.8h3" />,
  Server: <path d="M2.5 4c0-1.1 2.5-2 5.5-2s5.5.9 5.5 2-2.5 2-5.5 2-5.5-.9-5.5-2v8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V4M2.5 8c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2" />,
  Deploy: <path d="M8 10.5v-8M5 5.2l3-3 3 3M2.5 10v3.5h11V10" />,
  AI: <path d="M8.2 8a3 3 0 1 1-6 0 3 3 0 0 1 6 0H14v2.4M11.4 8v2" />,
  Assistant: <path d="M2.5 3h11v8H8l-3 2.5V11H2.5zM5.5 6h5M5.5 8.3h3" />,
  Speed: <path d="M2.5 11.5a5.5 5.5 0 1 1 11 0M8 11.5l2.6-3.6" />,
  Content: <path d="M3.5 2h6l3 3v9h-9zM9.5 2v3h3M6 8.2h4M6 10.8h4" />,
};

/** Both page gutters, which the room's width counts and the row does not have. */
const GUTTERS = 80;

/**
 * What needs a look on the admin home (docs/redesign `NeedsALook.html`): operations and site health from the engine's
 * `home` surface, which never repeats the Library card. Each finding is a card and the cards share one row; those that
 * do not fit wait behind the square at its end. It is not drawn while there is nothing to point out. A phone gets one
 * line that opens in place, so the documents start on the first screen.
 */
export default function NeedsALook({ folded = false }: { folded?: boolean }) {
  const insights = useAgentInsights("home");
  const width = useRoomWidth() - GUTTERS;
  const [open, setOpen] = useState(false);
  if (insights.state.mode !== "agent" || insights.state.data.insights.length === 0) return null;
  const list = insights.state.data.insights;
  const cards = (some: AgentInsight[]) =>
    some.map((insight) => (
      <Reflow key={insight.key}>
        <li>
          <HealthCard insight={insight} insights={insights} />
        </li>
      </Reflow>
    ));

  if (folded) {
    return (
      <details className="nal-fold" data-tile="needs-a-look">
        <summary style={{ "--k": SEVERITY_COLOR[list[0].severity] } as CSSProperties}>
          <i aria-hidden="true" />
          <b>
            {plural(list.length, "needs", "need")} a look
          </b>
          <span>{list[0].headline}</span>
        </summary>
        <ul className="nal-row" style={{ "--n": 1 } as CSSProperties}>
          {cards(list)}
        </ul>
      </details>
    );
  }

  const { shown, waiting } = healthRow(list.length, width);
  const rest = list.slice(shown);
  return (
    <section className="nal" data-tile="needs-a-look" aria-label="Needs a look">
      <ul className={waiting > 0 ? "nal-row more" : "nal-row"} style={{ "--n": shown } as CSSProperties}>
        {cards(list.slice(0, shown))}
        {waiting > 0 && (
          <li>
            <button type="button" className="nal-more" aria-expanded={open} onClick={() => startTransition(() => setOpen(!open))}>
              <b>{open ? "−" : `+${waiting}`}</b>
              {open ? "Show fewer" : "more"}
            </button>
          </li>
        )}
      </ul>
      {open && waiting > 0 && (
        <ul className="nal-row" style={{ "--n": Math.min(rest.length, shown) } as CSSProperties}>
          {cards(rest)}
        </ul>
      )}
    </section>
  );
}

function HealthCard({ insight, insights: { answer, act, pending, defer, undo } }: { insight: AgentInsight; insights: ReturnType<typeof useAgentInsights> }) {
  const folded = pending[insight.key];
  if (folded) return <InsightFolded folded={folded} onUndo={() => undo(insight.key)} />;
  const area = healthArea(insight.detector);
  return (
    <article className={`nal-card ${insight.severity}`}>
      <span className="area">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {AREA_ICONS[area]}
        </svg>
        {area}
      </span>
      <div className="say">
        <h3>{insight.headline}</h3>
        <p>{insight.body}</p>
      </div>
      <InsightActions
        insight={insight}
        onAct={() => void answer(insight, "acted")}
        onDo={(does) => act(insight, does)}
        onSnooze={(days) => defer(insight, "snooze", days)}
        onDismiss={() => defer(insight, "dismiss")}
      />
    </article>
  );
}
