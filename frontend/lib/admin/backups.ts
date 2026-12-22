import type { BackupRun } from "./client";
import { formatDay } from "../dates";

export type BackupSummary = { tone: "ok" | "warn" | "none"; text: string };

/**
 * The one line the panel opens with: the newest dump, and whether a restore has been proven.
 * A restore that failed is reported ahead of a newer dump that has not been checked yet.
 */
export function summariseBackups(runs: BackupRun[], now: Date): BackupSummary {
  const latest = runs[0];
  if (!latest) return { tone: "none", text: "No backup has been reported yet." };
  const when = ageLabel(latest.finished_at, now);
  if (!latest.ok) return { tone: "warn", text: `The last backup failed ${when}.` };
  const failedRestore = runs.find((run) => run.restore_ok === false);
  if (failedRestore && failedRestore === runs.find((run) => run.restore_ok !== null)) {
    return { tone: "warn", text: `Last backup ${when}, but its restore check failed.` };
  }
  const proven = runs.find((run) => run.restore_ok === true);
  if (!proven) return { tone: "none", text: `Last backup ${when}; no restore check has run yet.` };
  return { tone: "ok", text: `Last backup ${when}; a restore was proven ${ageLabel(proven.restore_checked_at ?? proven.finished_at, now)}.` };
}

/** What is known about one dump: why it failed, or whether it was restored and checked. */
export function dumpDetail(run: BackupRun): string {
  if (!run.ok) return run.error ?? "Failed, with no reason given.";
  if (run.restore_ok === null || !run.restore_checked_at) return "not restored to check it yet";
  const day = formatDay(run.restore_checked_at, { local: true });
  return run.restore_ok ? `restored and checked on ${day}` : `restore failed on ${day}: ${run.restore_error ?? "no reason given"}`;
}

function ageLabel(iso: string, now: Date): string {
  const hours = Math.floor((now.getTime() - new Date(iso).getTime()) / 3_600_000);
  if (hours < 1) return "less than an hour ago";
  if (hours < 48) return `${hours} h ago`;
  return `${Math.floor(hours / 24)} days ago`;
}
