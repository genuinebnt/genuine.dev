import type { AnswerState } from "../companion/answer";
import { AgentRefused, sendToolResult, startRun } from "./client";
import { answerCall } from "./clientActions";
import type { ChatMode } from "./composer";
import type { Background, OpenPage } from "./context";
import { emptyView, reduce, waitingForOwner, type RunView } from "./reducer";
import { capResetDate, refusalProblem, sentence } from "./messages";

export type Asked = { text: string; thread: string | null };

/** What goes with a question: the conversation it belongs to, what the owner has open, how much the run may do and whether the smaller model answers. */
export type AskOptions = { thread: string | null; context?: Background; open?: OpenPage; mode?: ChatMode; smallModel?: boolean; signal?: AbortSignal };

/**
 * One question to the assistant from outside the chat, followed to its end. `onView` gets the run as it goes and the conversation
 * it is kept in, which is known before the first word. Rejects when the run could not be started.
 */
export async function followQuestion(prompt: string, options: AskOptions, onView: (view: RunView, thread: string | null) => void = () => undefined): Promise<{ view: RunView; thread: string | null }> {
  let view: RunView = { ...emptyView, status: "streaming" };
  let thread = options.thread;
  const show = (next: RunView) => {
    view = next;
    onView(view, thread);
  };
  await startRun(
    { prompt, thread: options.thread, context: options.context, open: options.open, mode: options.mode, smallModel: options.smallModel, onThread: (id) => (thread = id) },
    (frame) => {
      show(reduce(view, frame));
      // A tool this browser runs: answered here as in the chat, or the run would wait for it forever.
      if (frame.t !== "effect" || frame.effect.effect !== "run_tool" || frame.effect.site !== "client" || !view.runId) return;
      const run = view.runId;
      const call = frame.effect.call;
      void answerCall(call)
        .then((result) => sendToolResult(run, call.id, result))
        .catch(() => undefined)
        .finally(() => show(reduce(view, { t: "answered", call: call.id })));
    },
    options.signal ?? new AbortController().signal,
  );
  // The stream ended without the server's last frame: the run may still be going, but this answer can't follow it.
  if (view.status === "streaming") show(reduce(view, { t: "connection_lost" }));
  return { view, thread };
}

const NO_ANSWER = "The assistant did not answer. Try again.";
const NEEDS_OK = "The assistant needs your OK for something. Open the conversation to answer.";

/** Why a run gave no answer, in words for the owner; null when it did, or is still going. */
function shortfall(view: RunView): string | null {
  if (waitingForOwner(view).length > 0) return NEEDS_OK;
  if (view.status === "failed") return sentence(view.problem ?? { id: "stopped_early" });
  if (view.status === "paused") return sentence(view.problem ?? { id: "cap_reached", vars: { date: capResetDate(new Date()) } });
  return view.status === "done" && !view.text.trim() ? NO_ANSWER : null;
}

/** The run as an Ask card draws it. */
export function answerOf(view: RunView, label: string): AnswerState {
  const message = shortfall(view);
  if (message) return { phase: "failed", reason: "failed", message, partial: view.text };
  if (view.status === "streaming") return view.text ? { phase: "streaming", label, text: view.text } : { phase: "waiting", label };
  return view.text ? { phase: "done", label, text: view.text } : { phase: "idle" };
}

/** Why a question never started, in words for the owner. */
export function notStarted(error: unknown): string {
  if (error instanceof AgentRefused) return sentence(refusalProblem(error.status, error.message));
  return sentence({ id: navigator.onLine ? "site_unreachable" : "offline" });
}

/**
 * One question to the assistant, answered when the run ends: for a place that keeps the finished answer. `onView` sees the run on its way.
 * `context` is what the owner has open, background for this turn. Throws the sentence the run ended with when it did not finish,
 * so the caller can show it as it is.
 */
export async function askAssistant(prompt: string, options: AskOptions, onView?: (view: RunView, thread: string | null) => void): Promise<Asked> {
  const { view, thread } = await followQuestion(prompt, options, onView);
  const message = shortfall(view);
  if (message) throw new Error(message);
  if (!view.text.trim()) throw new Error(NO_ANSWER);
  return { text: view.text, thread };
}
