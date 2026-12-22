import { startRun } from "./client";
import type { Background } from "./context";
import { emptyView, reduce, type RunView } from "./reducer";
import { capResetDate, sentence } from "./messages";

export type Asked = { text: string; thread: string | null };

/**
 * One question to the assistant, answered when the run ends: for a panel that shows a finished answer rather than a
 * stream (the editor's AI tab). `context` is what the owner has open, background for this turn. Throws the sentence the
 * run ended with when it did not finish, so the caller can show it as it is.
 */
export async function askAssistant(prompt: string, options: { thread: string | null; context?: Background; signal?: AbortSignal }): Promise<Asked> {
  let view: RunView = emptyView;
  let thread = options.thread;
  await startRun(
    { prompt, thread: options.thread, context: options.context, onThread: (id) => (thread = id) },
    (frame) => {
      view = reduce(view, frame);
    },
    options.signal ?? new AbortController().signal,
  );
  // The stream ended without the server's last frame: the run may still be going, but this answer can't follow it.
  if (view.status === "streaming" || view.status === "idle") view = reduce(view, { t: "connection_lost" });
  if (view.status === "idle") throw new Error("The assistant did not answer. Try again.");
  if (view.status === "failed" || view.status === "paused") throw new Error(sentence(view.problem ?? (view.status === "paused" ? { id: "cap_reached", vars: { date: capResetDate(new Date()) } } : { id: "stopped_early" })));
  if (view.pending.length > 0) {
    throw new Error("The assistant needs your OK for something. Open it in the Assistant page to answer.");
  }
  if (!view.text.trim()) throw new Error("The assistant did not answer. Try again.");
  return { text: view.text, thread };
}
