import { API } from "../api";
import { getToken } from "../auth/session";
import { anythingRunning } from "./jobsStore";

/** Often enough that the server's few seconds of quiet are never missed, rarely enough to cost nothing. */
export const TYPING_REPORT_EVERY_MS = 2_000;

/**
 * Builds the function the editor calls on every keystroke: it tells the server "the owner is typing" at most once per interval,
 * and only while the assistant has something running, because the report exists to make background runs hold still.
 */
export function createTypingReporter(options: { send: () => void; active: () => boolean; now: () => number }): () => void {
  let last = Number.NEGATIVE_INFINITY;
  return () => {
    if (!options.active()) return;
    const at = options.now();
    if (at - last < TYPING_REPORT_EVERY_MS) return;
    last = at;
    options.send();
  };
}

function send() {
  void fetch(`${API}/api/admin/agent/typing`, { method: "POST", headers: { authorization: `Bearer ${getToken() ?? ""}` }, keepalive: true }).catch(() => {});
}

/** The owner just typed in a draft. */
export const reportTyping = createTypingReporter({ send, active: anythingRunning, now: () => Date.now() });
