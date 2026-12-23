import { formatDay, formatTime } from "../dates";
import { plural } from "../plural";
import { authed } from "./client";

/** What the server does on its own, as `GET /api/admin/jobs` lists it (backend `infra::jobs`). */
export interface JobRow {
  key: string;
  title: string;
  /** "every 30 s", "weekly", "after each change". */
  runs: string;
  note: string;
  error: string | null;
  last_at: string | null;
  took_ms: number | null;
  next_at: string | null;
  running: boolean;
  /** The owner may start it now: it is harmless twice in a row and sends nothing to readers. */
  by_hand: boolean;
}

export const adminJobs = async (): Promise<JobRow[]> => (await authed("/api/admin/jobs")).json();

export const adminRunJob = async (key: string): Promise<void> => {
  await authed(`/api/admin/jobs/${encodeURIComponent(key)}/run`, { method: "POST" });
};

const HOUR_MS = 3_600_000;

/** A moment near `now` as a person says it: "12 s ago", "in 18 s", "today 03:10", "tomorrow 04:00", "31 Dec". */
export function nearTime(iso: string, now: Date): string {
  const at = new Date(iso);
  const away = Math.abs(at.getTime() - now.getTime());
  if (away < HOUR_MS) {
    const seconds = Math.round(away / 1000);
    const span = seconds < 60 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
    return at > now ? `in ${span}` : `${span} ago`;
  }
  const day = (offset: number) => formatDay(new Date(now.getTime() + offset * 24 * HOUR_MS), { local: true });
  const name = [["yesterday", -1], ["today", 0], ["tomorrow", 1]].find(([, offset]) => day(offset as number) === formatDay(at, { local: true }));
  return name ? `${name[0]} ${formatTime(at, { local: true })}` : formatDay(at, { local: true });
}

/** "under 1 s", "48 s", "3 min". */
export function tookInWords(ms: number): string {
  if (ms < 1000) return "under 1 s";
  const seconds = Math.round(ms / 1000);
  return seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

/** The panel's heading note: how many failed last time. */
export function jobsNeedingALook(jobs: JobRow[]): string {
  const failed = jobs.filter((job) => job.error).length;
  return failed === 0 ? "all fine" : `${plural(failed, "needs", "need")} a look`;
}
