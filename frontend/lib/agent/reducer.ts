import type { Frame, Run, ToolCall } from "./wire";

/** What a person needs to do next, if anything. */
export type Pending =
  | { kind: "owner"; call: ToolCall }
  | { kind: "browser"; call: ToolCall };

export type RunView = {
  /** Nothing yet, the stream is open, or how it ended. */
  status: "idle" | "streaming" | "done" | "stopped" | "failed" | "paused";
  runId?: string;
  text: string;
  /** Calls waiting for the owner's answer or for this browser to run them, oldest first. */
  pending: Pending[];
  /** Tools the model was refused, so the screen can say so rather than look stuck. */
  denied: { call: ToolCall; reason: string }[];
  run?: Run;
  /** A sentence for the person when the run could not be driven. */
  error?: string;
  /** The server speaks a newer contract than this page was built for. */
  contractMismatch?: boolean;
};

export const emptyView: RunView = { status: "idle", text: "", pending: [], denied: [] };

export type Action = Frame | { t: "answered"; call: string } | { t: "connection_lost" };

function finishedStatus(run: Run): RunView["status"] {
  switch (run.state.state) {
    case "done":
      return "done";
    case "budget_stopped":
      return "paused";
    case "failed":
    case "cancelled":
      return "stopped";
    default:
      return "streaming";
  }
}

/** Folds one frame into what the screen shows. Pure, so the same frames always give the same screen. */
export function reduce(view: RunView, action: Action): RunView {
  switch (action.t) {
    case "started":
      return {
        ...emptyView,
        status: "streaming",
        runId: action.run,
        contractMismatch: action.contract.split(".")[0] !== "0" ? true : undefined,
      };
    case "text":
      return { ...view, text: view.text + action.text };
    case "effect": {
      const effect = action.effect;
      if (effect.effect === "request_owner") {
        return { ...view, pending: [...view.pending, { kind: "owner", call: effect.call }] };
      }
      if (effect.effect === "run_tool" && effect.site === "client") {
        return { ...view, pending: [...view.pending, { kind: "browser", call: effect.call }] };
      }
      if (effect.effect === "report_denied") {
        return { ...view, denied: [...view.denied, { call: effect.call, reason: effect.reason }] };
      }
      if (effect.effect === "suspend") return { ...view, status: "paused" };
      return view;
    }
    case "answered":
      return { ...view, pending: view.pending.filter((item) => item.call.id !== action.call) };
    case "finished":
      return { ...view, run: action.run, pending: [], status: finishedStatus(action.run) };
    case "failed":
      return { ...view, status: "failed", pending: [], error: action.message };
    case "connection_lost":
      // The server's last frame never arrived: the run may still be going, but this screen can no longer follow it.
      return view.status === "streaming"
        ? { ...view, status: "failed", error: "The connection dropped before the assistant finished." }
        : view;
  }
}
