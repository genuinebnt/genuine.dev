"use client";

import { failureWords } from "../../../lib/failureWords";
import type { RunView, Step } from "../../../lib/agent/reducer";
import type { GoOnFrom } from "../../../lib/agent/client";
import type { Problem } from "../../../lib/agent/messages";
import { showToast } from "../../../lib/toast";
import { useAssistantThread } from "./AssistantProvider";
import Notice, { type Steps } from "./Notice";

/** Whether an answer failed or was stopped after some steps, which can be taken up where it ended. */
export const wasCutShort = (view: RunView) => (view.status === "failed" || view.status === "stopped") && view.steps.length > 0;

/** Goes on from a place in an answer that is over, and says so when it cannot. */
function useGoOn() {
  const { goOnFrom, busy } = useAssistantThread();
  const goOn = (run: string, from: GoOnFrom) =>
    void goOnFrom(run, from).catch((error: unknown) => showToast({ tone: "error", text: failureWords(error, "The answer could not be gone on from there. Try again in a moment.") }));
  return { goOn, busy };
}

/** The message that says why an answer was cut short, with the same way on as the button of `goOnWhereItEnded`. */
export function CutShortNotice({ run, problem, steps }: { run: string; problem: Problem; steps: Steps }) {
  const { goOn, busy } = useGoOn();
  return <Notice problem={problem} steps={{ ...steps, go_on: busy ? undefined : () => goOn(run, { from: "stop" }) }} />;
}

/** For an answer that failed or was stopped after some steps: takes it up where it ended. */
export function goOnWhereItEnded(view: RunView) {
  return wasCutShort(view) && view.runId && <GoOn run={view.runId} from={{ from: "stop" }} label="Go on" tip="Takes up the answer where it stopped. Its steps are kept, not paid for again." />;
}

/** On a step of an answer that is over: goes on from it, or takes it again when it failed. */
export function GoOnFromStep({ run, step }: { run: string; step: Step }) {
  return step.state === "failed" ? (
    <GoOn run={run} from={{ from: "again", call: step.call.id }} label="Retry this step" tip="Takes this step again and goes on from it, as a new version of the answer" />
  ) : (
    <GoOn run={run} from={{ from: "after", call: step.call.id }} label="Go on from here" tip="Keeps the steps up to this one and answers again from it, as a new version" />
  );
}

/**
 * Goes on from a step of an answer that is over, as another version of it (docs/redesign `Agent`, "Branch from here" and "Resume
 * from step 4"): nothing before that step is asked, paid for or done again.
 */
function GoOn({ run, from, label, tip }: { run: string; from: GoOnFrom; label: string; tip: string }) {
  const { goOn, busy } = useGoOn();
  return (
    <button
      type="button"
      className="go-on"
      data-tip={tip}
      disabled={busy}
      onClick={() => goOn(run, from)}
    >
      {label}
    </button>
  );
}
