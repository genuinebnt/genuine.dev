"use client";

import { useEffect, useState } from "react";
import { formatCost } from "../../../lib/admin/aiSettings";
import { adminOutcomes, ACCEPT_BAR, judge, judgeAgents, MIN_DECIDED, type Judged, type JudgedAgent, type Verdict } from "../../../lib/admin/outcomes";

const CHIP: Record<Verdict | "dearer", { tone: string; label: string }> = {
  keep: { tone: "g", label: "keep" },
  below: { tone: "b", label: "below its bar" },
  dearer: { tone: "b", label: "twice the cost" },
  "too-early": { tone: "", label: "too early" },
};

/**
 * Kill criteria (board A10, plan §47): per kind of proposal, how often you accepted it over the last 30 days. The bar is the
 * plan's 30%; a kind with fewer than ten decisions says "too early". The assistant's agents also show what one accepted
 * proposal cost, since their calls are logged by agent; the editor's kinds do not, because theirs are priced per feature only.
 */
export function QualityPanel() {
  const [rows, setRows] = useState<Judged[] | null>(null);
  const [agents, setAgents] = useState<JudgedAgent[]>([]);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    adminOutcomes().then(
      (outcomes) => {
        setRows(judge(outcomes.kinds));
        setAgents(judgeAgents(outcomes.agents));
      },
      () => setFailed(true),
    );
  }, []);

  return (
    <section className="ly-pn set-pn">
      <h5 className="ly-pnh">
        <span>Quality · last 30 days</span>
      </h5>
      {failed && <p className="k-help err">Couldn&rsquo;t load the accepted rates.</p>}
      {rows && rows.length + agents.length === 0 && <p className="k-cap">Accept or reject a proposal in the editor and it is counted here.</p>}
      {rows && rows.length + agents.length > 0 && (
        <div className="ab-list">
          {rows.map((row) => (
            <div key={row.kind}>
              <span>{row.kind}</span>
              <span className="ab-m">
                {row.decided} decided{row.rate === null ? "" : ` · ${Math.round(row.rate * 100)}% accepted`}
              </span>
              <span className={`ab-chip r${CHIP[row.verdict].tone ? ` ${CHIP[row.verdict].tone}` : ""}`}>{CHIP[row.verdict].label}</span>
            </div>
          ))}
          {agents.map((row) => (
            <div key={`agent ${row.agent}`}>
              <span>{row.agent === "assistant" ? "Assistant, in chat" : `Agent: ${row.agent}`}</span>
              <span className="ab-m">
                {row.decided} decided · {Math.round(row.rate * 100)}% accepted{row.each !== null && ` · ${formatCost(row.each)} each`}
              </span>
              <span className={`ab-chip r${CHIP[row.verdict].tone ? ` ${CHIP[row.verdict].tone}` : ""}`}>{CHIP[row.verdict].label}</span>
            </div>
          ))}
        </div>
      )}
      <span className="k-cap">
        The bar is {Math.round(ACCEPT_BAR * 100)}% accepted, judged after {MIN_DECIDED} decisions. A feature below it is for you to switch off; the assistant never does.
      </span>
    </section>
  );
}
