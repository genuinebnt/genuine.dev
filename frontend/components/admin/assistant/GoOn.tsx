"use client";

import { failureWords } from "../../../lib/failureWords";
import type { GoOnFrom } from "../../../lib/agent/threads";
import { showToast } from "../../../lib/toast";
import { useAssistantThread } from "./AssistantProvider";

/**
 * Goes on from a step of an answer that is over, as another version of it (docs/redesign `Agent`, "Branch from here" and "Resume
 * from step 4"): nothing before that step is asked, paid for or done again.
 */
export default function GoOn({ run, from, label, tip }: { run: string; from: GoOnFrom; label: string; tip: string }) {
  const { goOnFrom, busy } = useAssistantThread();
  return (
    <button
      type="button"
      data-tip={tip}
      disabled={busy}
      onClick={() => void goOnFrom(run, from).catch((error: unknown) => showToast({ tone: "error", text: failureWords(error, "The answer could not be gone on from there. Try again in a moment.") }))}
    >
      {label}
    </button>
  );
}
