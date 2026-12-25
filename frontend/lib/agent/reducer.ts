import type { Rating } from "./ratings";
import { compose, type Composing } from "./composing";
import type { Estimate } from "./estimate";
import type { Asked } from "./finished/open";
import type { Standing } from "./waiting";
import { modelProblem, ruleProblem, type Problem, type Waiting } from "./messages";
import type { Finding, Frame, Run, ToolCall } from "./wire";

/** What a person needs to do next, if anything. */
export type Pending =
  /** `unsent` is the answer the owner gave when it did not reach the run: the card says so and offers it again. */
  | { kind: "owner"; call: ToolCall; unsent?: "accept" | "reject" }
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
  /** Nothing yet, waiting for a free place (`line`), the stream is open, or how it ended. `unsent` was taken out of the line. */
  status: "idle" | "line" | "streaming" | "done" | "stopped" | "failed" | "paused" | "unsent";
  /** Where the message stands while its status is `line`. */
  line?: Standing;
  runId?: string;
  text: string;
  /** Text was the last thing the model sent: it is writing the answer, not waiting on the model or a tool. */
  writing?: boolean;
  /** The calls the model is writing, or wrote last: their words can be shown before anything is saved. */
  composing?: Composing;
  /** The server tool calls so far, oldest first. */
  steps: Step[];
  /** An answer read back from its conversation: what it did is known only once it is asked for (`keptSteps`). */
  stepsUnread?: boolean;
  /** Calls waiting for the owner's answer or for this browser to run them, oldest first. */
  pending: Pending[];
  /** Tools the model was refused, so the screen can say so rather than look stuck. */
  denied: { call: ToolCall; reason: string }[];
  run?: Run;
  /** What went wrong, as a message of the catalogue (`messages.ts`). */
  problem?: Problem;
  /** The run waits on purpose before it goes on: a model is tried again, or left alone for a while. */
  waiting?: Waiting;
  /** The server said this ended run changed nothing, so its changes are not asked for. */
  changedNothing?: boolean;
  /** The posts it offered covers for, by slug, on a stored answer; while a run is on screen its steps say so. */
  covers?: string[];
  /** The owner paused it: what was running has finished, and nothing new starts until Resume. */
  held?: boolean;
  /** The server speaks a newer contract than this page was built for. */
  contractMismatch?: boolean;
  /** What the owner thought of the answer. */
  rating?: Rating;
  /** What the owner added while the run was going; the run takes each at its next step. */
  steered?: string[];
  /** What this agent's longer runs usually take and cost, once known; the run line shows it after ten seconds. */
  estimate?: Estimate | null;
  /** What running tools found early, by call: a title and lines, shown as a card while the run goes (board 22h). */
  partials?: Record<string, PartialCard>;
  /** What the checker is doing while a proposal is looked over, before its card appears. */
  checking?: string;
  /** The models that answered, in turn, while the owner has the site choose. */
  models?: string[];
  /** What the checker could not get fixed, by the id of the call whose card carries it. */
  checks?: Record<string, Finding[]>;
};

/** A result found early: what it is and the lines found so far. */
export type PartialCard = { title: string; items: { label: string; detail?: string; href?: string }[] };

/** Reads a partial frame's content as a card; anything that is not a title with lines is not one. */
export function asPartialCard(content: unknown): PartialCard | null {
  if (typeof content !== "object" || content === null) return null;
  const { title, items } = content as { title?: unknown; items?: unknown };
  if (typeof title !== "string" || !Array.isArray(items)) return null;
  const lines = items.flatMap((item): PartialCard["items"] => {
    const { label, detail, href } = (item ?? {}) as { label?: unknown; detail?: unknown; href?: unknown };
    if (typeof label !== "string") return [];
    // The address of a page on the web: anything else (a script, a path of this site) is not made into a link.
    const page = typeof href === "string" && /^https?:\/\//i.test(href) ? href : undefined;
    return [{ label, detail: typeof detail === "string" ? detail : undefined, ...(page && { href: page }) }];
  });
  return lines.length > 0 ? { title, items: lines } : null;
}

/** Whether the run has not ended: it is working, or it waits for its turn or for budget and goes on by itself. */
export const isGoing = (view: RunView) => view.status === "line" || view.status === "streaming" || view.status === "paused";

/** The changes the owner is asked about, oldest first. */
export const waitingForOwner = (view: RunView) => view.pending.filter((item): item is Extract<Pending, { kind: "owner" }> => item.kind === "owner");

/** The tools the run was not let use. A change the owner refused is not one: they know. */
export const notLet = (view: RunView) => view.denied.filter(({ reason }) => reason !== "owner_denied").map(({ call }) => call.tool);

/** How many steps have ended, each of which may have brought in something to read. */
export const endedSteps = (view: RunView) => view.steps.filter((step) => step.state !== "running").length;

/** One of them as the finished reading takes it, with what the checker still had to say. */
export const askedOf = (view: RunView, call: ToolCall): Asked => ({ run: view.runId ?? "", call: call.id, tool: call.tool, args: (call.args ?? {}) as Record<string, unknown>, findings: view.checks?.[call.id], steps: endedSteps(view) });

/** Differs whenever the run may have changed something more: a step ended, or the run did. */
export const changeStamp = (view: RunView) => `${view.status} ${endedSteps(view)}`;

/** Whether there may be changes of this run to list: it ended, or a step of it did, and it is not known to have changed nothing. */
export const mayHaveChanged = (view: RunView) => !view.changedNothing && (!isGoing(view) || view.steps.some((step) => step.state !== "running"));

export const emptyView: RunView = { status: "idle", text: "", steps: [], pending: [], denied: [] };

export type Action =
  | Frame
  | { t: "answered"; call: string }
  /** An answer that never reached the run: its card is asked again. */
  | { t: "unanswered"; item: Pending }
  /** The run was over before the answer reached it. */
  | { t: "answered_late" }
  | { t: "connection_lost" }
  /** The server had no free place: the message waits in its line. */
  | { t: "in_line"; standing: Standing }
  /** The run never started: the server refused it, or could not be reached. */
  | { t: "refused"; problem: Problem }
  | { t: "rated"; rating: Rating | null }
  | { t: "steered"; text: string }
  | { t: "estimated"; estimate: Estimate | null }
  /** The owner chose to wait longer: a new view, so the silence is counted from now. */
  | { t: "keep_waiting" }
  /** The server said it is still there and nothing else, which ends the silence too. */
  | { t: "alive" };

/** How a finished run reads on screen: the owner's own Stop is quiet, anything else says what happened and what to do. */
function ending(run: Run): Pick<RunView, "status" | "problem"> {
  const state = run.state;
  switch (state.state) {
    case "done":
      return { status: "done" };
    case "budget_stopped":
      return { status: "paused" };
    case "cancelled":
      return { status: "stopped" };
    case "failed":
      if (state.kind === "model") return { status: "failed", problem: modelProblem(state.class) };
      if (state.reason.rule === "cancelled") return { status: "stopped" };
      return { status: "failed", problem: ruleProblem(state.reason) };
    default:
      return { status: "streaming" };
  }
}

/** The calls still waiting once `call` got its answer. */
const without = (pending: Pending[], call: string) => pending.filter((item) => item.call.id !== call);

/** What shows the run has moved on from a wait. */
const ENDS_A_WAIT = new Set<Action["t"]>(["text", "composing", "effect", "progress", "partial", "heartbeat", "tool_done", "checking", "finished", "failed", "connection_lost"]);

const ENDS_COMPOSING = new Set<Action["t"]>(["effect", "checking", "checked", "tool_done", "waiting", "finished", "failed", "connection_lost"]);

/** Folds one frame into what the screen shows. Pure, so the same frames always give the same screen. */
export function reduce(view: RunView, action: Action): RunView {
  if (view.waiting && ENDS_A_WAIT.has(action.t)) view = { ...view, waiting: undefined };
  // Anything the run does after the model spoke ends the answer whose calls were being written.
  if (view.composing?.open && ENDS_COMPOSING.has(action.t)) view = { ...view, composing: { ...view.composing, open: false } };
  switch (action.t) {
    case "started":
      return {
        ...emptyView,
        // The estimate is asked for when the message is sent, which may be before the stream says it started.
        estimate: view.estimate,
        stepsUnread: view.stepsUnread,
        status: "streaming",
        runId: action.run,
        contractMismatch: action.contract.split(".")[0] !== "0" ? true : undefined,
      };
    case "text":
      // The model only speaks again once every call of the step before has its answer.
      return { ...view, text: view.text + action.text, writing: true, checking: undefined, pending: view.pending.length > 0 ? [] : view.pending };
    case "composing":
      return { ...view, composing: compose(view.composing, action), writing: false, checking: undefined, pending: view.pending.length > 0 ? [] : view.pending };
    case "effect": {
      const effect = action.effect;
      view = { ...view, writing: false };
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
    case "waiting":
      return { ...view, waiting: { why: action.why, ms: action.ms } };
    case "answering":
      return view.models?.includes(action.model) ? view : { ...view, models: [...(view.models ?? []), action.model] };
    case "rated":
      return { ...view, rating: action.rating ?? undefined };
    case "steered":
      return { ...view, steered: [...(view.steered ?? []), action.text] };
    case "keep_waiting":
    case "alive":
      return { ...view };
    case "answered":
      return { ...view, pending: without(view.pending, action.call) };
    case "unanswered":
      // A run this screen lost sight of may still be waiting; one whose end it saw is not.
      return view.run || view.status === "done" || view.status === "stopped" ? view : { ...view, pending: [action.item, ...without(view.pending, action.item.call.id)] };
    case "answered_late":
      return { ...view, problem: { id: "answer_too_late" } };
    case "finished":
      return { ...view, run: action.run, pending: [], ...ending(action.run) };
    case "failed":
      return { ...view, status: "failed", pending: [], problem: { id: "run_fault", detail: action.message } };
    case "in_line":
      return { ...view, status: "line", line: action.standing };
    case "refused":
      return { ...view, status: "failed", pending: [], problem: action.problem };
    case "connection_lost":
      if (view.status === "line") return { ...view, status: "unsent", line: undefined };
      // The server's last frame never arrived: the run may still be going, but this screen can no longer follow it.
      return view.status === "streaming"
        ? { ...view, status: "failed", problem: { id: "connection_lost" } }
        : view;
    default:
      // A frame from a newer server than this page: nothing to show for it.
      return view;
  }
}
