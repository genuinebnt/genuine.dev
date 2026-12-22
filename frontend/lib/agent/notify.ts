/** The catalogue's toasts: something that happened in front of the owner (docs/AGENT-PLAN.md §56). */

import { showToast } from "../toast";
import { say, type NextStep, type Problem, type Tone } from "./messages";

const TOAST_TONE = { ok: "ok", info: "info", warn: "info", error: "error" } as const satisfies Record<Tone, string>;

/** Shows the message with its next step, when the caller can do it. One with a button stays until it is used or dismissed. */
export function notify(problem: Problem, steps: Partial<Record<NextStep, () => void>> = {}): number {
  const entry = say(problem);
  const run = steps[entry.next.step];
  return showToast({
    tone: TOAST_TONE[entry.tone],
    text: entry.what,
    detail: entry.means,
    action: run && { label: entry.next.label, run },
    sticky: Boolean(run),
  });
}
