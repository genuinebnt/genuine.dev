import type { AnswerState } from "../companion/answer";
import { AgentRefused, followRun, sendToolResult, startRun } from "./client";
import { answerCall } from "./clientActions";
import type { ChatMode } from "./composer";
import type { Background, OpenPage } from "./context";
import { refreshJobs } from "./jobsStore";
import { tellNewTurn } from "./newTurns";
import { emptyView, reduce, waitingForOwner, type RunView } from "./reducer";
import { capResetDate, refusalProblem, sentence } from "./messages";
import { getThread, viewFromStored } from "./threads";
import type { Frame, ToolCall } from "./wire";

export type Asked = { text: string; thread: string | null };

/** What goes with a question: the conversation it belongs to, what the owner has open, how much the run may do and whether the smaller model answers. */
export type AskOptions = { thread: string | null; context?: Background; open?: OpenPage; mode?: ChatMode; smallModel?: boolean; signal?: AbortSignal };

/** A tool this browser runs, asked for by a frame of `run`; null for every other frame. */
const browserCall = (frame: Frame): ToolCall | null => (frame.t === "effect" && frame.effect.effect === "run_tool" && frame.effect.site === "client" ? frame.effect.call : null);

/** Frames after which the lists of what runs and what waits for the owner are out of date. */
const changesJobs = (frame: Frame) => frame.t === "started" || frame.t === "finished" || frame.t === "failed" || (frame.t === "effect" && frame.effect.effect === "request_owner");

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
      if (frame.t === "started" && thread) tellNewTurn({ thread, run: frame.run });
      if (changesJobs(frame)) refreshJobs();
      // A tool this browser runs: answered here as in the chat, or the run would wait for it forever.
      const run = view.runId;
      const call = browserCall(frame);
      if (!call || !run) return;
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

/**
 * An answer of `thread` that is already being written, followed from its first word to its end. A run the server no longer holds is
 * read from the conversation. `watching` is whether another place follows it too, which then runs the tools it asks a browser for.
 */
async function followAnswer(run: string, thread: string, { signal, watching }: { signal: AbortSignal; watching: boolean }, onView: (view: RunView) => void): Promise<RunView> {
  let view: RunView = { ...emptyView, status: "streaming", runId: run };
  const show = (next: RunView) => {
    view = next;
    onView(view);
  };
  const held = await followRun(
    run,
    (frame, past) => {
      show(reduce(view, frame));
      if (changesJobs(frame) && !past) refreshJobs();
      const call = browserCall(frame);
      if (!call || watching) return;
      // Asked before anyone here was listening: doing it now could move the owner to another page.
      const done = past ? Promise.resolve({ ok: false as const, message: "The window was closed before this was done." }) : answerCall(call);
      void done
        .then((result) => sendToolResult(run, call.id, result))
        .catch(() => undefined)
        .finally(() => show(reduce(view, { t: "answered", call: call.id })));
    },
    signal,
  );
  if (!held) {
    const kept = (await getThread(thread)).turns_list.find((turn) => turn.run_id === run);
    if (kept) show(viewFromStored(kept));
  }
  if (view.status === "streaming") show(reduce(view, { t: "connection_lost" }));
  return view;
}

const NO_ANSWER = "The assistant did not answer. Try again.";
const STOPPED = "Stopped before it answered.";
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
  return { text: textOf(view), thread };
}

/** The answer of a run that has ended. Throws the sentence it ended with when there is none. */
export function textOf(view: RunView): string {
  const message = shortfall(view);
  if (message) throw new Error(message);
  if (!view.text.trim()) throw new Error(view.status === "stopped" ? STOPPED : NO_ANSWER);
  return view.text;
}

/** The answer of `run` in `thread` once it is written, for a place that comes back to a conversation still being answered. */
export async function rejoinAnswer(run: string, thread: string, options: { signal: AbortSignal; watching: boolean }, onView: (view: RunView) => void): Promise<string> {
  return textOf(await followAnswer(run, thread, options, onView));
}
