import type { Estimate } from "./estimate";
import type { Finding, Frame, Run, ToolCall } from "./wire";

/** What a person needs to do next, if anything. */
export type Pending =
  | { kind: "owner"; call: ToolCall }
  | { kind: "browser"; call: ToolCall };

/** One server tool call of a run, as the run card lists it: what it was, whether it is still going, how it ended. */
export type Step = {
  call: ToolCall;
  state: "running" | "ok" | "failed";
  /** How long it ran, once it ended. */
  ms?: number;
  /** What the tool last said while it ran. */
  note?: string;
  done?: number;
  total?: number;
};

export type RunView = {
  /** Nothing yet, the stream is open, or how it ended. */
  status: "idle" | "streaming" | "done" | "stopped" | "failed" | "paused";
  runId?: string;
  text: string;
  /** The server tool calls so far, oldest first. */
  steps: Step[];
  /** Calls waiting for the owner's answer or for this browser to run them, oldest first. */
  pending: Pending[];
  /** Tools the model was refused, so the screen can say so rather than look stuck. */
  denied: { call: ToolCall; reason: string }[];
  run?: Run;
  /** A sentence for the person when the run could not be driven. */
  error?: string;
  /** The owner paused it: what was running has finished, and nothing new starts until Resume. */
  held?: boolean;
  /** The server speaks a newer contract than this page was built for. */
  contractMismatch?: boolean;
  /** The owner marked the answer wrong, with what they said was wrong (empty when nothing). Absent when it stands. */
  flag?: string;
  /** What the owner added while the run was going; the run takes each at its next step. */
  steered?: string[];
  /** What this agent's longer runs usually take and cost, once known; the run line shows it after ten seconds. */
  estimate?: Estimate | null;
  /** What running tools found early, by call: a title and lines, shown as a card while the run goes (board 22h). */
  partials?: Record<string, PartialCard>;
  /** What the checker is doing while a proposal is looked over, before its card appears. */
  checking?: string;
  /** What the checker could not get fixed, by the id of the call whose card carries it. */
  checks?: Record<string, Finding[]>;
};

/** A result found early: what it is and the lines found so far. */
export type PartialCard = { title: string; items: { label: string; detail?: string }[] };

/** Reads a partial frame's content as a card; anything that is not a title with lines is not one. */
export function asPartialCard(content: unknown): PartialCard | null {
  if (typeof content !== "object" || content === null) return null;
  const { title, items } = content as { title?: unknown; items?: unknown };
  if (typeof title !== "string" || !Array.isArray(items)) return null;
  const lines = items.flatMap((item): PartialCard["items"] => {
    const { label, detail } = (item ?? {}) as { label?: unknown; detail?: unknown };
    return typeof label === "string" ? [{ label, detail: typeof detail === "string" ? detail : undefined }] : [];
  });
  return lines.length > 0 ? { title, items: lines } : null;
}

/** Whether the run has not ended: it is working, or it waits for budget and goes on by itself. */
export const isGoing = (view: RunView) => view.status === "streaming" || view.status === "paused";

export const emptyView: RunView = { status: "idle", text: "", steps: [], pending: [], denied: [] };

export type Action =
  | Frame
  | { t: "answered"; call: string }
  /** An answer that never reached the run: its card is asked again. */
  | { t: "unanswered"; item: Pending }
  | { t: "connection_lost" }
  | { t: "flagged"; note: string | null }
  | { t: "steered"; text: string }
  | { t: "estimated"; estimate: Estimate | null }
  /** The owner chose to wait longer: a new view, so the silence is counted from now. */
  | { t: "keep_waiting" };

const MODEL_FAILURES: Record<string, string> = {
  timeout: "The model stopped answering partway through. Retry, or try again in a minute.",
  transient: "The model's service had a problem. Retry in a moment.",
  rate_limited: "The model's service has reached a limit. Retry in a minute; if it fails again, today's quota for this model may be used up, so choose another in Settings → AI.",
  auth: "The model's key was refused. Check it in Settings → AI.",
  context_too_long: "This conversation is too long for the model. Start a new chat.",
  refused: "The model declined to answer this. Try rewording it.",
};

const RULE_STOPS: Record<string, string> = {
  max_steps: "It used all its steps before finishing. Retry with a narrower question.",
  wall_time: "It ran out of time before finishing. Retry, or ask something smaller.",
  tokens: "It reached this run's size limit before finishing. Retry with a narrower question.",
  cost: "It reached this run's spending limit before finishing. Retry with a narrower question.",
  consecutive_tool_errors: "Its tools kept failing, so it stopped. Retry in a moment.",
  stagnation: "It was going in circles, so it stopped. Try rewording the question.",
};

/** How a finished run reads on screen: the owner's own Stop is quiet, anything else says what happened and what to do. */
function ending(run: Run): Pick<RunView, "status" | "error"> {
  const state = run.state;
  switch (state.state) {
    case "done":
      return { status: "done" };
    case "budget_stopped":
      return { status: "paused" };
    case "cancelled":
      return { status: "stopped" };
    case "failed":
      if (state.kind === "model") return { status: "failed", error: MODEL_FAILURES[state.class] ?? "The model call failed. Retry." };
      if (state.reason.rule === "cancelled") return { status: "stopped" };
      if (state.reason.rule === "gave_up") {
        const said = typeof state.reason.reason === "string" ? state.reason.reason : "";
        return { status: "failed", error: said ? `It could not finish this: ${said}` : "It said it could not finish this." };
      }
      return { status: "failed", error: RULE_STOPS[state.reason.rule] ?? "It stopped before finishing. Retry." };
    default:
      return { status: "streaming" };
  }
}

/** The calls still waiting once `call` got its answer. */
const without = (pending: Pending[], call: string) => pending.filter((item) => item.call.id !== call);

/** Folds one frame into what the screen shows. Pure, so the same frames always give the same screen. */
export function reduce(view: RunView, action: Action): RunView {
  switch (action.t) {
    case "started":
      return {
        ...emptyView,
        // The estimate is asked for when the message is sent, which may be before the stream says it started.
        estimate: view.estimate,
        status: "streaming",
        runId: action.run,
        contractMismatch: action.contract.split(".")[0] !== "0" ? true : undefined,
      };
    case "text":
      // The model only speaks again once every call of the step before has its answer.
      return { ...view, text: view.text + action.text, checking: undefined, pending: view.pending.length > 0 ? [] : view.pending };
    case "effect": {
      const effect = action.effect;
      if (effect.effect === "request_owner" || effect.effect === "run_tool") view = { ...view, checking: undefined };
      if (effect.effect === "request_owner") {
        return { ...view, pending: [...view.pending, { kind: "owner", call: effect.call }] };
      }
      if (effect.effect === "run_tool" && effect.site === "client") {
        return { ...view, pending: [...view.pending, { kind: "browser", call: effect.call }] };
      }
      if (effect.effect === "run_tool") {
        // A call the owner allowed starts now, so a screen that joined late does not ask about it again.
        return { ...view, steps: [...view.steps, { call: effect.call, state: "running" }], pending: without(view.pending, effect.call.id) };
      }
      if (effect.effect === "hold") return { ...view, held: true };
      if (effect.effect === "release") return { ...view, held: false, status: "streaming" };
      if (effect.effect === "report_denied") {
        return { ...view, denied: [...view.denied, { call: effect.call, reason: effect.reason }], pending: without(view.pending, effect.call.id) };
      }
      if (effect.effect === "suspend") return { ...view, status: "paused" };
      return view;
    }
    case "progress":
    case "heartbeat": {
      // A heartbeat repeats what the tool last said; one that says nothing new keeps the earlier note.
      const said = { note: action.note, done: action.done, total: action.total };
      return {
        ...view,
        steps: view.steps.map((step) =>
          step.call.id === action.call
            ? { ...step, note: said.note ?? step.note, done: said.done ?? step.done, total: said.total ?? step.total }
            : step,
        ),
      };
    }
    case "partial": {
      const card = asPartialCard(action.content);
      return card ? { ...view, partials: { ...view.partials, [action.call]: card } } : view;
    }
    case "estimated":
      return { ...view, estimate: action.estimate };
    case "tool_done":
      return {
        ...view,
        steps: view.steps.map((step) => (step.call.id === action.call ? { ...step, state: action.ok ? "ok" : "failed", ms: action.ms } : step)),
      };
    case "checking":
      return { ...view, checking: "Checking the proposal" };
    case "checked":
      return { ...view, checks: { ...view.checks, [action.call]: action.findings } };
    case "flagged":
      return { ...view, flag: action.note ?? undefined };
    case "steered":
      return { ...view, steered: [...(view.steered ?? []), action.text] };
    case "keep_waiting":
      return { ...view };
    case "answered":
      return { ...view, pending: without(view.pending, action.call) };
    case "unanswered":
      return isGoing(view) ? { ...view, pending: [action.item, ...without(view.pending, action.item.call.id)] } : view;
    case "finished":
      return { ...view, run: action.run, pending: [], ...ending(action.run) };
    case "failed":
      return { ...view, status: "failed", pending: [], error: action.message };
    case "connection_lost":
      // The server's last frame never arrived: the run may still be going, but this screen can no longer follow it.
      return view.status === "streaming"
        ? { ...view, status: "failed", error: "The connection dropped before the assistant finished." }
        : view;
  }
}
