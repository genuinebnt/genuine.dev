import { composingCall } from "./composing";
import type { Estimate } from "./estimate";
import { CATALOGUE, waitingProblem } from "./messages";
import type { RunView } from "./reducer";
import { STALL_AFTER_MS } from "./stall";
import { doingLabel, stepLabel } from "./steps";

/**
 * What any long piece of work looks like on screen (AGENT-PLAN §53). Plain data only, so a background job can send it over
 * the wire, store it and replay it; a chat run maps into it with {@link runStatus}. Times are ms since the epoch.
 */
export type ProgressStatus = {
  state: "working" | "paused" | "done" | "failed" | "stopped";
  /** What is happening now, in plain words: "Writing section 3 of 8". Read out to screen readers when it changes. */
  doing: string;
  /** A short measure shown after `doing` that changes often, so it is not read out: "340 words". */
  count?: string;
  startedAt: number;
  endedAt?: number;
  /**
   * When the work last gave a sign of life. Thirty quiet seconds while working, with no timed wait that explains them, is a
   * stall. Left out, the work is never called stalled.
   */
  heardAt?: number;
  wait?: ProgressWait;
  steps: ProgressStep[];
  /** What runs like this usually take, from history; shown after ten seconds. */
  usual?: Estimate;
  costMicros?: number;
};

export type ProgressWaitReason = "model" | "retry" | "rate_limit" | "provider_down" | "spend_cap" | "owner" | "browser" | "paused";

export type ProgressWait = {
  why: ProgressWaitReason;
  /** When it goes on by itself; left out when nobody knows or a person has to act. */
  resumesAt?: number;
  /** One more sentence for the person. `{seconds}` in it is filled with the seconds left until `resumesAt`. */
  detail?: string;
};

export type ProgressStep = {
  id: string;
  label: string;
  state: "queued" | "running" | "waiting" | "done" | "failed";
  note?: string;
  done?: number;
  total?: number;
  ms?: number;
  /** Where what this step made can be read: a part's draft. */
  href?: string;
  /** The words of this step as they are being written. */
  live?: string;
  /** The sections of a part. One level only. */
  steps?: ProgressStep[];
  /** Keeps the sections out of sight while they still count: a part nobody is working on yet. */
  folded?: boolean;
};

const MODEL_WAITS = { retrying: "retry", rate_limited: "rate_limit", circuit_open: "provider_down" } as const;

/** What an answer being written is on: the heading it has reached, and once there is enough to count, how many words. */
function writing(text: string): { doing: string; count?: string } {
  const heading = [...text.matchAll(/^#{1,4}\s+(.+?)\s*#*$/gm)].at(-1)?.[1]?.replace(/[*_`]/g, "");
  const words = text.split(/\s+/).filter(Boolean).length;
  return { doing: heading ? `Writing “${heading}”` : "Writing the answer", count: words < 40 ? undefined : `${words} words` };
}

/** A tool's own note, with its count unless the note already says it. */
function withCount(note: string, done: number | undefined, total: number | undefined): string {
  if (!total || note.includes(`of ${total}`)) return note;
  return `${note} · ${done ?? 0} of ${total}`;
}

type Clock = {
  askedAt: number;
  heardAt: number;
  /** When the current wait on the model's service was first seen, so it can count down. */
  waitingSince?: number;
};

/** A chat run as the progress card draws it. */
export function runStatus(view: RunView, { askedAt, heardAt, waitingSince }: Clock): ProgressStatus {
  const steps: ProgressStep[] = view.steps.map((step) => ({
    id: step.call.id,
    label: step.state === "running" ? doingLabel(step.call) : stepLabel(step.call),
    state: step.state === "running" ? "running" : step.state === "failed" ? "failed" : "done",
    note: step.note,
    done: step.done,
    total: step.total,
    ms: step.ms,
  }));
  const base = { startedAt: askedAt, heardAt, steps, usual: view.estimate ?? undefined, costMicros: view.run?.usage.cost_micros };
  const over = (state: ProgressStatus["state"]): ProgressStatus => {
    const spent = view.steps.reduce((sum, step) => sum + (step.ms ?? 0), 0);
    const summary = view.steps.slice(0, 2).map((step) => stepLabel(step.call)).join(" · ");
    return { ...base, state, doing: summary, heardAt: undefined, usual: undefined, endedAt: askedAt + spent };
  };
  const waitingOn = (state: ProgressStatus["state"], doing: string, wait: ProgressWait): ProgressStatus => ({ ...base, state, doing, wait });

  // The panel's banner says what happened and when the budget comes back; the card does not say it twice.
  if (view.status === "paused") return waitingOn("paused", "Waiting for budget", { why: "spend_cap" });
  if (view.status === "failed") return over("failed");
  if (view.status === "stopped") return over("stopped");
  if (view.status !== "streaming") return over("done");

  if (view.pending.some((item) => item.kind === "owner")) return waitingOn("paused", "Waiting for your yes", { why: "owner", detail: "Nothing goes on until you answer the card below." });
  if (view.held) return waitingOn("paused", "Paused", { why: "paused", detail: "Nothing new starts until you resume." });
  if (view.pending.length > 0) return waitingOn("working", "Waiting for this page to run a step", { why: "browser" });
  if (view.waiting) {
    const why = MODEL_WAITS[view.waiting.why];
    const resumesAt = (waitingSince ?? heardAt) + view.waiting.ms;
    // A provider being left alone has a banner that says so, so the card only counts down to the next try.
    if (why === "provider_down") return waitingOn("working", "Waiting for the model to answer again", { why, resumesAt });
    const message = CATALOGUE[waitingProblem(view.waiting, 0).id];
    return waitingOn("working", message.what, { why, resumesAt, detail: message.means });
  }
  if (view.checking) return { ...base, state: "working", doing: view.checking };
  const running = view.steps.findLast((step) => step.state === "running");
  if (running) {
    const doing = withCount(running.note ? `${doingLabel(running.call)} · ${running.note}` : doingLabel(running.call), running.done, running.total);
    return { ...base, state: "working", doing };
  }
  const written = view.composing?.open ? composingCall(view.composing) : null;
  if (written) return { ...base, state: "working", doing: doingLabel(written.call), count: written.words < 3 ? undefined : `${written.words} words` };
  if (view.writing) return { ...base, state: "working", ...writing(view.text) };
  return waitingOn("working", "Waiting for the model", { why: "model" });
}

/** How many whole seconds working progress has been quiet, once that is long enough to call it stalled; null otherwise. */
export function stalledFor(status: ProgressStatus, now: number): number | null {
  if (status.state !== "working" || status.heardAt === undefined) return null;
  if (status.wait && (status.wait.why === "owner" || status.wait.why === "browser" || (status.wait.resumesAt ?? 0) > now)) return null;
  const quiet = now - status.heardAt;
  return quiet >= STALL_AFTER_MS ? Math.floor(quiet / 1000) : null;
}

/** "48 s", "1 m 48 s", "1 h 2 m": how long something has been going, to the second. */
export function clockText(ms: number): string {
  const seconds = Math.max(0, Math.floor(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  const minutes = Math.floor(seconds / 60);
  return minutes < 60 ? `${minutes} m ${seconds % 60} s` : `${Math.floor(minutes / 60)} h ${minutes % 60} m`;
}

/** The word at the head of the card. */
export function headWord(status: ProgressStatus, now: number): string {
  if (stalledFor(status, now) !== null) return "Stalled";
  if (status.state === "paused") return status.wait?.why === "owner" ? "Needs you" : "Paused";
  if (status.state === "working") return status.wait && status.wait.why !== "model" ? "Waiting" : "Working";
  if (status.state === "failed") return "Failed";
  if (status.state === "stopped") return "Stopped";
  return status.steps.length === 0 ? "Done" : `${status.steps.length} ${status.steps.length === 1 ? "step" : "steps"}`;
}

/** The sections of the parts, or the parts themselves where they have none. */
const leaves = (steps: ProgressStep[]): ProgressStep[] => steps.flatMap((step) => (step.steps?.length ? step.steps : [step]));

/**
 * The bar under the head: a share of the whole only where the whole is known (steps still queued, or a tool that counts),
 * a sliding one otherwise, and none when nothing is moving.
 */
export function progressBar(status: ProgressStatus): { done: number; total: number } | "sliding" | null {
  if (status.state !== "working") return null;
  const all = leaves(status.steps);
  if (all.some((step) => step.state === "queued")) return { done: all.filter((step) => step.state === "done").length, total: all.length };
  const counted = all.findLast((step) => step.state === "running" && step.total);
  return counted?.total ? { done: Math.min(counted.done ?? 0, counted.total), total: counted.total } : "sliding";
}

/** One calm sentence under the head when the wait needs explaining, or null while the head says enough. */
export function progressNote(status: ProgressStatus, now: number): string | null {
  if (stalledFor(status, now) !== null) return null;
  const { wait } = status;
  if (wait?.detail?.includes("{seconds}")) return wait.detail.replace("{seconds}", String(Math.max(1, Math.ceil(((wait.resumesAt ?? now) - now) / 1000))));
  if (wait?.resumesAt !== undefined && wait.resumesAt > now) {
    const next = status.state === "paused" ? "It goes on" : "Trying again";
    return [wait.detail, `${next} in ${clockText(wait.resumesAt - now + 999)}.`].filter(Boolean).join(" ");
  }
  if (wait?.detail) return wait.detail;
  if (status.state !== "working") return null;
  const elapsed = now - status.startedAt;
  const heard = status.heardAt === undefined ? null : Math.floor(Math.max(0, now - status.heardAt) / 1000);
  if (elapsed >= 180_000 && heard !== null) return `Still working. Nothing is stuck, last sign ${heard} s ago.`;
  if (elapsed < 30_000) return null;
  return wait?.why === "model" ? "Still waiting for the model. The run goes on if you leave this page." : "This is a long one. The run goes on if you leave this page.";
}
