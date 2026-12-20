"use client";

import { useCallback, useState } from "react";
import StatusLabel from "../../ui/StatusLabel";
import { testResultText } from "../../../lib/admin/settingsDraft";

/** Where a Test stands: untouched, running, or finished with its time or reason (board 27, M220). */
export type TestState = { kind: "idle" } | { kind: "testing" } | { kind: "ok"; ms: number } | { kind: "failed"; reason: string };

/**
 * Runs one test and keeps its state. `run` resolves with the time it took in ms (or nothing, and the hook times it)
 * and throws with the reason it failed.
 */
export function useTestAction(run: () => Promise<number | void>, reasonOf: (error: unknown) => string): [TestState, () => void] {
  const [state, setState] = useState<TestState>({ kind: "idle" });
  const start = useCallback(() => {
    setState({ kind: "testing" });
    const began = performance.now();
    run().then(
      (ms) => setState({ kind: "ok", ms: typeof ms === "number" ? ms : Math.round(performance.now() - began) }),
      (error) => setState({ kind: "failed", reason: reasonOf(error) }),
    );
  }, [run, reasonOf]);
  return [state, start];
}

/** The one Test control: a status label ("OK · 412 ms", "Failed · sender", "Testing…", "Not tested") and the button. */
export default function TestAction({ state, onTest, label = "Test" }: { state: TestState; onTest: () => void; label?: string }) {
  return (
    <>
      <span className="set-test" role="status" data-tile="test-status">
        {state.kind === "idle" && <StatusLabel kind="untested" />}
        {state.kind === "testing" && <StatusLabel kind="testing" />}
        {state.kind === "ok" && <StatusLabel kind="ok" detail={`${state.ms} ms`} />}
        {state.kind === "failed" && (
          <span data-tip={testResultText({ ok: false, reason: state.reason })}>
            <StatusLabel kind="failed" detail={state.reason} />
          </span>
        )}
      </span>
      <button type="button" className="set-btn" disabled={state.kind === "testing"} onClick={onTest}>
        {label}
      </button>
    </>
  );
}
