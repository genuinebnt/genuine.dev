"use client";

import { capResetDate, type Problem } from "../../../lib/agent/messages";
import Closable from "./Closable";
import Notice from "./Notice";
import type { Turn } from "./useAssistant";

/** The one state that holds for the whole panel right now, if any: the model is left alone, or the budget is used up. */
export function panelProblem(turns: Turn[], now: Date): Problem | null {
  const last = turns.findLast((turn) => turn.role === "bot");
  if (last?.role !== "bot") return null;
  const { view } = last;
  if (view.waiting?.why === "circuit_open") return { id: "circuit_open" };
  if (view.status === "paused") return { id: "cap_reached", vars: { date: capResetDate(now) } };
  return view.problem?.id === "cap_reached" ? view.problem : null;
}

/** The panel's banner (AGENT-PLAN §56): one for the whole conversation, gone by itself once the state is over. */
export default function PanelBanner({ turns, onStop }: { turns: Turn[]; onStop: () => void }) {
  const problem = panelProblem(turns, new Date());
  const last = turns.findLast((turn) => turn.role === "bot");
  if (!problem || last?.role !== "bot") return null;
  // Named by the run, so the next one that meets the same state says it again.
  return (
    <Closable name={`banner ${problem.id} ${last.view.runId ?? last.at}`}>
      <Notice problem={problem} steps={{ stop: onStop }} banner />
    </Closable>
  );
}
