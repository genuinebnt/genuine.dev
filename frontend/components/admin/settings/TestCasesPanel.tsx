"use client";

import { useEffect, useState } from "react";
import { adminEvalCases, countByState, decideEvalCase, type EvalCase } from "../../../lib/admin/evalCases";
import { failureReason } from "../../../lib/admin/client";
import { showToast } from "../../../lib/toast";

/**
 * The test cases drafted from runs that ended the same way (board A14, plan §63 H3). Each is a proposal: nothing runs it yet
 * (the replay runner is §14), and nothing is kept until the owner says so.
 */
export function TestCasesPanel() {
  const [cases, setCases] = useState<EvalCase[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    adminEvalCases().then(setCases, () => setFailed(true));
  }, []);

  async function decide(one: EvalCase, state: "kept" | "dismissed") {
    const before = one.state;
    setCases((rows) => rows && rows.map((row) => (row.id === one.id ? { ...row, state } : row)));
    try {
      await decideEvalCase(one.id, state);
    } catch (error) {
      setCases((rows) => rows && rows.map((row) => (row.id === one.id ? { ...row, state: before } : row)));
      showToast({ text: failureReason(error, "Not saved. The test case is back where it was.") });
    }
  }

  const counts = cases ? countByState(cases) : null;
  return (
    <section className="ly-pn" id="quality">
      <h5 className="ly-pnh">
        <span>Test cases from failed runs</span>
        {counts && <span className="wri-cap">{counts.proposed} proposed · {counts.kept} kept</span>}
      </h5>
      {failed && <p className="k-help err">Couldn&rsquo;t load the test cases.</p>}
      {cases && cases.length === 0 && <p className="k-cap">When three of your runs in a month end the same way, a test case is drafted here from your newest question that ended that way.</p>}
      {cases?.map((one) => (
        <div className={`ab-card${one.state === "dismissed" ? " dim" : ""}`} key={one.id}>
          <div className="ab-row">
            <span className={`ab-chip ${one.state === "kept" ? "g" : one.state === "proposed" ? "v" : ""}`}>{one.state}</span>
            <span className="ab-m">{one.words}</span>
          </div>
          <span className="ab-k">Your question</span>
          <div className="ab-q">{one.prompt}</div>
          <span className="ab-k">What the test checks</span>
          <div className="ab-q">{one.expectation}</div>
          <div className="ab-btns">
            {one.state !== "kept" && (
              <button type="button" className="k-btn xs go" onClick={() => void decide(one, "kept")}>
                Keep
              </button>
            )}
            {one.state !== "dismissed" && (
              <button type="button" className="k-btn xs" onClick={() => void decide(one, "dismissed")}>
                Dismiss
              </button>
            )}
          </div>
        </div>
      ))}
      <span className="k-cap">Kept cases wait for the replay runner; until it exists they are a list, not a gate. A dismissed case is not drafted again for the same cause.</span>
    </section>
  );
}
