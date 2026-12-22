import { API } from "../api";
import { getToken } from "../auth/session";
import { AgentRefused } from "./client";
import type { Waiting } from "./inbox";

/** A run going now, as the jobs tray lists it. */
export type RunningJob = {
  run: string;
  thread: string | null;
  title: string;
  /** What its tool last said, in plain words. */
  note: string | null;
  done: number | null;
  total: number | null;
  steps: number;
  /** The owner paused it. */
  paused: boolean;
  /** This month's AI cap holds it; it goes on by itself once there is budget again. */
  out_of_budget: boolean;
  /** The item its latest tool call is about, when it names one. */
  target: ItemRef | null;
};

/** An item of the site as the assistant's tools name it: `document` (a slug), `series` (a slug) or `idea` (an id). */
export type ItemRef = { kind: "document" | "series" | "idea"; id: string };

/** The running job that is working on `item` now, if any. */
export function workOn(running: RunningJob[], item: ItemRef): RunningJob | null {
  return running.find((job) => job.target?.kind === item.kind && job.target.id === item.id) ?? null;
}

/** A change waiting for the owner's answer, and the conversation it came from. */
export type NeedsYouJob = Waiting & { thread: string | null };

/** A run that ended lately. */
export type RecentJob = {
  run: string;
  thread: string | null;
  title: string;
  ending: "finished" | "failed" | "stopped" | "interrupted";
  summary: string | null;
  ended_at: string;
};

export type Jobs = { running: RunningJob[]; needs_you: NeedsYouJob[]; recent: RecentJob[] };

export const noJobs: Jobs = { running: [], needs_you: [], recent: [] };

/** The assistant's work right now: running, waiting on the owner, and finished lately. */
export async function getJobs(signal?: AbortSignal): Promise<Jobs> {
  const res = await fetch(`${API}/api/admin/agent/jobs`, { headers: { authorization: `Bearer ${getToken() ?? ""}` }, cache: "no-store", signal });
  if (!res.ok) throw new AgentRefused(res.status, "The assistant's jobs couldn't be loaded.");
  return (await res.json()) as Jobs;
}

/** "1 running · 2 need you", the tray's heading; only the parts that are not zero. Empty when there is nothing to say. */
export function headline(jobs: Jobs): string {
  const parts = [];
  if (jobs.running.length > 0) parts.push(`${jobs.running.length} running`);
  if (jobs.needs_you.length > 0) parts.push(`${jobs.needs_you.length} ${jobs.needs_you.length === 1 ? "needs" : "need"} you`);
  return parts.join(" · ");
}

/** How far a job is, 0 to 1, or null when its tool has not said how many parts there are. */
export function share(job: Pick<RunningJob, "done" | "total">): number | null {
  if (job.done === null || job.total === null || job.total <= 0) return null;
  return Math.min(1, Math.max(0, job.done / job.total));
}

/** "142 of 310", or the number of steps when the tool counts nothing. */
export function progressText(job: RunningJob): string {
  const how = job.done !== null && job.total !== null ? `${job.done} of ${job.total}` : job.steps > 0 ? `${job.steps} ${job.steps === 1 ? "step" : "steps"}` : "starting";
  return job.out_of_budget ? `${how} · waiting for budget` : job.paused ? `${how} · paused` : how;
}

/** How soon to ask again: quickly while something runs or the tray is open, slowly otherwise. */
export function pollDelayMs(jobs: Jobs, trayOpen: boolean): number {
  return jobs.running.length > 0 || trayOpen ? 3_000 : 30_000;
}
