import { API } from "./apiBase";
import type { DrillAlert } from "./admin/restoreDrills";

/** One day of the 90-day strip; `uptime` is null for a day with no checks. */
export type UptimeDay = { day: string; uptime: number | null };

export type DeployOutcome = "live" | "failed" | "rolled_back";

/** `GET /api/status/history`: everything the public status page shows. */
export type StatusHistory = {
  uptime_30: number | null;
  uptime_90: number | null;
  latest_probe: { at: string; ok: boolean; latency_ms: number | null } | null;
  days: UptimeDay[];
  deploys: { sha: string; finished_at: string; seconds: number; outcome: DeployOutcome }[];
  incidents: { title: string; body: string; started_at: string; ended_at: string | null }[];
  backup: { dumped_at: string; ok: boolean; restore_ok: boolean | null; restore_checked_at: string | null } | null;
  restore_drill: { alert: DrillAlert; passed_at: string | null };
};

/** The figures and the moment they were read, which relative times ("3 hours ago") are measured from. */
export type StatusSnapshot = { history: StatusHistory; readAt: number };

/** Null when the API is unreachable; the page then says so instead of showing stale figures. */
export async function fetchStatusHistory(): Promise<StatusSnapshot | null> {
  try {
    const res = await fetch(`${API}/api/status/history`, { cache: "no-store" });
    return res.ok ? { history: (await res.json()) as StatusHistory, readAt: Date.now() } : null;
  } catch {
    return null;
  }
}

/** Checks arrive every minute; a newest check older than this means the probe itself has stopped. */
const STALE_AFTER_MS = 5 * 60 * 1000;

export type SiteState = "operational" | "down" | "stale";

export function siteState(history: StatusHistory, now: number): SiteState {
  const latest = history.latest_probe;
  if (!latest || now - Date.parse(latest.at) > STALE_AFTER_MS) return "stale";
  return latest.ok ? "operational" : "down";
}

export function formatUptime(percent: number | null): string {
  if (percent === null) return "–";
  // Never round a day with a failure up to 100%.
  const floored = Math.floor(percent * 100) / 100;
  return `${floored === 100 ? "100" : floored.toFixed(2)}%`;
}

/** "12 seconds ago", "3 hours ago", "2 days ago". */
export function relativeAge(iso: string, now: number): string {
  const seconds = Math.max(0, Math.round((now - Date.parse(iso)) / 1000));
  const units: [number, string][] = [[86400, "day"], [3600, "hour"], [60, "minute"], [1, "second"]];
  for (const [size, name] of units) {
    if (seconds >= size) {
      const count = Math.floor(seconds / size);
      return `${count} ${name}${count === 1 ? "" : "s"} ago`;
    }
  }
  return "just now";
}

/** "48 s", "1 m 31 s". */
export function shortDuration(totalSeconds: number): string {
  const seconds = Math.max(0, Math.round(totalSeconds));
  return seconds < 60 ? `${seconds} s` : `${Math.floor(seconds / 60)} m ${seconds % 60} s`;
}

/** Height of a day's bar in percent: full when nothing failed, shorter the more of the day failed, never invisible. */
export function dayBarHeight(uptime: number | null): number {
  if (uptime === null) return 12;
  return Math.max(12, Math.round(100 - (100 - uptime) * 20));
}

/** The Restore drill row on the public page: only the verdict, never the reason. */
export function restoreDrillLine(
  drill: StatusHistory["restore_drill"],
  now: number,
): { text: string; tone: "ok" | "bad" | "dim" } {
  const passed = drill.passed_at ? `passed · ${relativeAge(drill.passed_at, now)}` : "passed";
  switch (drill.alert) {
    case "ok":
      return { text: passed, tone: "ok" };
    case "never_proven":
      return { text: "not run yet", tone: "dim" };
    case "failing":
      return { text: "failed", tone: "bad" };
    case "stale_backup":
      return { text: "backup is out of date", tone: "bad" };
    case "overdue":
      return { text: `overdue · last ${passed}`, tone: "bad" };
    case "stalled":
      return { text: "waiting for the server", tone: "dim" };
  }
}
