import { ownerFetch } from "../auth/session";
import { anythingRunning } from "./jobsStore";

/** Often enough that the server's few seconds of quiet are never missed, rarely enough to cost nothing. */
export const TYPING_REPORT_EVERY_MS = 2_000;

/** A little under the time the server's connection to the model stays open when nothing uses it. */
export const ASKING_REPORT_EVERY_MS = 60_000;

/** Builds the function a box calls on every keystroke: it sends its report at most once per interval, and only while `active`. */
export function createTypingReporter(options: { send: () => void; active: () => boolean; now: () => number; every: number }): () => void {
  let last = Number.NEGATIVE_INFINITY;
  return () => {
    if (!options.active()) return;
    const at = options.now();
    if (at - last < options.every) return;
    last = at;
    options.send();
  };
}

function report(what: "typing" | "asking") {
  void ownerFetch(`/api/admin/agent/${what}`, { method: "POST", keepalive: true }).catch(() => {});
}

/** The owner just typed in a draft. Sent only while the assistant has something running: it makes background runs hold still. */
export const reportTyping = createTypingReporter({ send: () => report("typing"), active: anythingRunning, now: () => Date.now(), every: TYPING_REPORT_EVERY_MS });

/** The owner is writing a question, so the server opens its connection to the model before the question is sent. */
export const reportAsking = createTypingReporter({ send: () => report("asking"), active: () => true, now: () => Date.now(), every: ASKING_REPORT_EVERY_MS });
