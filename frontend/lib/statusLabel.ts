import { READ_PERCENT } from "./readPercent";
import { twoDigits } from "./dates";

/** Every state the site names with a status label (M111): posts, series, Library entries, jobs and agent proposals. */
export type StatusKind =
  | "read"
  | "progress"
  | "new"
  | "ongoing"
  | "complete"
  | "not-started"
  | "soon"
  | "draft"
  | "scheduled"
  | "live"
  | "running"
  | "needs-you"
  | "done"
  | "failed"
  | "gap"
  | "planned"
  | "ok"
  | "testing"
  | "untested";

export type StatusTone = "good" | "active" | "fresh" | "accent" | "warn" | "bad" | "quiet";

/** The word and colour each kind is drawn with (boards 11, 12, 27, 30). */
export const STATUS: Record<StatusKind, { word: string; tone: StatusTone }> = {
  read: { word: "Read", tone: "good" },
  progress: { word: "In progress", tone: "active" },
  new: { word: "New", tone: "fresh" },
  ongoing: { word: "Ongoing", tone: "active" },
  complete: { word: "Complete", tone: "good" },
  "not-started": { word: "Not started", tone: "quiet" },
  soon: { word: "Soon", tone: "quiet" },
  draft: { word: "Draft", tone: "quiet" },
  scheduled: { word: "Scheduled", tone: "accent" },
  live: { word: "Live", tone: "good" },
  running: { word: "Running", tone: "active" },
  "needs-you": { word: "Needs you", tone: "warn" },
  done: { word: "Done", tone: "good" },
  failed: { word: "Failed", tone: "bad" },
  gap: { word: "Gap", tone: "accent" },
  planned: { word: "Planned", tone: "quiet" },
  ok: { word: "OK", tone: "good" },
  testing: { word: "Testing…", tone: "quiet" },
  untested: { word: "Not tested", tone: "quiet" },
};

/** The label a post card or row carries: READ, IN PROGRESS with its percent, NEW, or nothing for a plain unread post. */
export function postStatus(percent: number | null, isNew: boolean): { kind: StatusKind; percent?: number } | null {
  if (percent !== null && percent >= READ_PERCENT) return { kind: "read" };
  if (percent !== null && percent > 0) return { kind: "progress", percent: Math.round(percent) };
  return isNew ? { kind: "new" } : null;
}

/** Rank numbers are two digits ("01") so a list of ten does not shift its titles (M259). */
export function formatRank(rank: number): string {
  return twoDigits(rank);
}

/** A document's state in the Library, drawn with the one status label (M111): DRAFT, SCHEDULED, LIVE. */
export function docStatusKind(status: "draft" | "scheduled" | "published"): StatusKind {
  return status === "published" ? "live" : status;
}
