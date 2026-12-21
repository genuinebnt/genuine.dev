"use client";

import { useEffect, useState } from "react";
import { adminOutcomes, ACCEPT_BAR, judge, MIN_DECIDED, type Judged, type Verdict } from "../../../lib/admin/outcomes";

const CHIP: Record<Verdict, { tone: string; label: string }> = {
  keep: { tone: "g", label: "keep" },
  below: { tone: "b", label: "below its bar" },
  "too-early": { tone: "", label: "too early" },
};

/**
 * Kill criteria (board A10, plan §47): per kind of proposal, how often you accepted it over the last 30 days. The bar is the
 * plan's 30%; a kind with fewer than ten decisions says "too early". Cost per accepted proposal is not shown: calls are
 * priced per feature, not per proposal kind, so that figure would be a guess.
 */
export function QualityPanel() {
  const [rows, setRows] = useState<Judged[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    adminOutcomes().then((outcomes) => setRows(judge(outcomes.kinds)), () => setFailed(true));
  }, []);

  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Quality · last 30 days</span>
      </h5>
      {failed && <p className="k-help err">Couldn&rsquo;t load the accepted rates.</p>}
      {rows && rows.length === 0 && <p className="k-cap">Accept or reject a proposal in the editor and it is counted here.</p>}
      {rows && rows.length > 0 && (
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
        </div>
      )}
      <span className="k-cap">
        The bar is {Math.round(ACCEPT_BAR * 100)}% accepted, judged after {MIN_DECIDED} decisions. A feature below it is for you to switch off; the assistant never does.
      </span>
    </section>
  );
}
