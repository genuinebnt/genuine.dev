import { authed } from "./client";

/** Wire shapes of `/api/admin/restore-drills` (backend `infra::restore_drill`). */

export type DrillAlert = "ok" | "never_proven" | "failing" | "stale_backup" | "overdue" | "stalled";
export type DrillSource = "content" | "dump";

export interface DrillCheck {
  name: string;
  ok: boolean;
  detail: string;
}

export interface DrillDiffLine {
  label: string;
  live: number;
  restored: number;
}

export interface DrillRun {
  id: string;
  source: DrillSource;
  trigger: "manual" | "schedule";
  state: "queued" | "running" | "done";
  requested_at: string;
  started_at: string | null;
  finished_at: string | null;
  ok: boolean | null;
  backup_ref: string | null;
  backup_taken_at: string | null;
  checks: DrillCheck[];
  diff: DrillDiffLine[];
  error: string | null;
}

export interface DrillStatus {
  alert: DrillAlert;
  /** One sentence that says why, worded for the owner. */
  reason: string;
  newest_good_dump: string | null;
  newest_good_content_backup: string | null;
  last_passed_at: string | null;
}

export interface DrillOverview {
  status: DrillStatus;
  drills: DrillRun[];
}

export const getRestoreDrills = async (): Promise<DrillOverview> => (await authed("/api/admin/restore-drills")).json();

export const startRestoreDrill = async (): Promise<DrillOverview> =>
  (await authed("/api/admin/restore-drills", { method: "POST" })).json();

export const SOURCE_LABELS: Record<DrillSource, string> = {
  content: "Content backup (GitHub)",
  dump: "Database dump (nightly)",
};

/** How loudly an alert shows: `none` is nothing wrong but nothing proven yet. */
export function alertTone(alert: DrillAlert): "ok" | "bad" | "warn" | "none" {
  switch (alert) {
    case "ok":
      return "ok";
    case "failing":
    case "stale_backup":
      return "bad";
    case "overdue":
    case "stalled":
      return "warn";
    case "never_proven":
      return "none";
  }
}

/** The page polls while a drill is queued or running. */
export const hasOpenDrill = (drills: DrillRun[]): boolean => drills.some((drill) => drill.state !== "done");

/** The newest finished drill of a source, which is what that source's row shows. */
export function newestFinished(drills: DrillRun[], source: DrillSource): DrillRun | undefined {
  return drills.find((drill) => drill.source === source && drill.state === "done");
}

/** The pill a drill shows: its state while open, its outcome once done. */
export function drillOutcome(drill: DrillRun): { label: string; tone: "ok" | "bad" | "none" } {
  if (drill.state === "queued") return { label: "queued", tone: "none" };
  if (drill.state === "running") return { label: "running", tone: "none" };
  return drill.ok ? { label: "passed", tone: "ok" } : { label: "failed", tone: "bad" };
}
