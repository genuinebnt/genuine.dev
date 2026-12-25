"use client";

import { useCallback, useEffect, useState } from "react";
import { adminEvalCases, adminRunTests, countByState, decideEvalCase, removeRunTest, verdictOf, type EvalCase, type RunTest } from "../../../lib/admin/evalCases";
import { failureReason } from "../../../lib/admin/client";
import { openAssistant } from "../../../lib/agent/dock";
import { showToast } from "../../../lib/toast";
import { useLoadError } from "../../../hooks/useLoadError";
import LoadError from "../LoadError";

/**
 * The test cases drafted from runs that ended the same way (board A14, plan §63 H3) and from answers marked "This was wrong", each
 * a proposal until the owner keeps it, and the runs saved as tests (§14). The server plays every saved run again when this list is read, so what it says is of today.
 */
export function TestCasesPanel() {
  const [cases, setCases] = useState<EvalCase[] | null>(null);
  const [tests, setTests] = useState<RunTest[] | null>(null);
  const { reason, failed, loaded } = useLoadError();
  const load = useCallback(() => {
    Promise.all([adminEvalCases(), adminRunTests()]).then(([drafted, saved]) => {
      setCases(drafted);
      setTests(saved);
      loaded();
    }, failed);
  }, [failed, loaded]);
  useEffect(load, [load]);

  async function decide(one: EvalCase, state: "kept" | "dismissed") {
    const before = one.state;
    setCases((rows) => rows && rows.map((row) => (row.id === one.id ? { ...row, state } : row)));
    try {
      await decideEvalCase(one.id, state);
      // Keeping a case saves its run as a test, and dismissing it takes that test away.
      setTests(await adminRunTests().catch(() => tests));
    } catch (error) {
      setCases((rows) => rows && rows.map((row) => (row.id === one.id ? { ...row, state: before } : row)));
      showToast({ text: failureReason(error, "Not saved. The test case is back where it was.") });
    }
  }

  async function remove(test: RunTest) {
    const before = tests;
    setTests((rows) => rows && rows.filter((row) => row.id !== test.id));
    try {
      await removeRunTest(test.id);
    } catch (error) {
      setTests(before);
      showToast({ text: failureReason(error, "Not removed. The test is still there.") });
    }
  }

  const counts = cases ? countByState(cases) : null;
  return (
    <section className="ly-pn set-pn" id="quality">
      <h5 className="ly-pnh">
        <span>Test cases</span>
        {counts && <span className="wri-cap">{counts.proposed} proposed · {counts.kept} kept</span>}
      </h5>
      {reason && <LoadError title="The test cases could not be loaded" reason={reason} onRetry={load} />}
      {cases && cases.length === 0 && <p className="k-cap">When three of your runs in a month end the same way, a test case is drafted here from your newest question that ended that way. An answer you mark with &ldquo;This was wrong&rdquo; becomes one too.</p>}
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
            {one.said_wrong && (
              <button type="button" className="k-btn xs" onClick={() => openAssistant({ draft: one.prompt })}>
                Ask it again
              </button>
            )}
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
      <span className="k-cap">Keeping a case from a run that failed saves the run as a test below. One about a wrong answer is yours to ask again, since only you can tell whether it is right now. A dismissed case is not drafted again.</span>
      {tests && tests.length > 0 && (
        <h5 className="ly-pnh">
          <span>Saved tests</span>
          <span className="wri-cap">
            {tests.filter((test) => test.result === "passes").length} of {tests.length} pass
          </span>
        </h5>
      )}
      {tests?.map((test) => {
        const verdict = verdictOf(test);
        return (
          <div className="ab-card" key={test.id}>
            <div className="ab-row">
              <span className={`ab-chip ${verdict.tone}`}>{verdict.chip}</span>
              <span className="ab-m">{verdict.says.split("`").map((part, index) => (index % 2 === 1 ? <code key={index}>{part}</code> : part))}</span>
            </div>
            <span className="ab-k">Your question</span>
            <div className="ab-q">{test.prompt}</div>
            <div className="ab-btns">
              <button type="button" className="k-btn xs" onClick={() => void remove(test)}>
                Remove
              </button>
            </div>
          </div>
        );
      })}
      {tests && <span className="k-cap">Each saved run was played again just now with its recorded answers and today&rsquo;s rules. No model is called and nothing is changed.</span>}
    </section>
  );
}
