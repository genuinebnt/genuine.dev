"use client";

import { failureWords } from "../../../lib/failureWords";
import type { RunView, Step } from "../../../lib/agent/reducer";
import type { GoOnFrom } from "../../../lib/agent/client";
import { showToast } from "../../../lib/toast";
import { useAssistantThread } from "./AssistantProvider";

/** For an answer that failed or was stopped after some steps: takes it up where it ended. */
export function goOnWhereItEnded(view: RunView) {
  const cutShort = (view.status === "failed" || view.status === "stopped") && view.steps.length > 0;
  return cutShort && view.runId && <GoOn run={view.runId} from={{ from: "stop" }} label="Go on" tip="Takes up the answer where it stopped. Its steps are kept, not paid for again." />;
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
  const { goOnFrom, busy } = useAssistantThread();
  return (
    <button
      type="button"
      className="go-on"
      data-tip={tip}
      disabled={busy}
      onClick={() => void goOnFrom(run, from).catch((error: unknown) => showToast({ tone: "error", text: failureWords(error, "The answer could not be gone on from there. Try again in a moment.") }))}
    >
      {label}
    </button>
  );
}
