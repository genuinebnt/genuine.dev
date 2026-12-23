"use client";

import { useEffect, useState } from "react";
import { useAgentInsights } from "../../../lib/admin/useAgentInsights";
import { usePhone } from "../../../lib/phone";
import { InsightLines } from "../InsightLines";
import Panel from "./Panel";

/** The page points at three things at most; a phone starts with one. */
const MOST_INSIGHTS = 3;

/** What the figures of `surface` say is worth doing. `empty` is what it says when that is nothing. */
export default function WorthDoing({ surface, empty, reload, className }: { surface: string; empty: string; reload: () => Promise<void>; className: string }) {
  const insights = useAgentInsights(surface);
  const phone = usePhone();
  const [all, setAll] = useState(false);
  const { state, pending } = insights;
  // What a card's button did, or its Undo took back, shows in the panels below at once.
  const did = Object.values(pending).filter((folded) => folded.what === "did").length;
  const [seen, setSeen] = useState(did);
  useEffect(() => {
    if (did === seen) return;
    setSeen(did);
    void reload();
  }, [did, seen, reload]);

  if (state.mode !== "agent") return null;
  const count = Math.min(state.data.insights.length, MOST_INSIGHTS);
  const waiting = state.data.insights.slice(0, MOST_INSIGHTS).filter((insight) => !pending[insight.key]).length;
  const shown = phone && !all ? 1 : MOST_INSIGHTS;
  return (
    <Panel title="Worth doing" note={count > 0 ? `${waiting} now` : undefined} className={className}>
      {count === 0 ? <p>{empty}</p> : <InsightLines insights={insights} most={shown} />}
      {count > shown && (
        <button type="button" className="aiu-lk" onClick={() => setAll(true)}>
          Show {count - shown} more
        </button>
      )}
    </Panel>
  );
}
