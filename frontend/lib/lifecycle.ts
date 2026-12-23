import { twoDigits } from "./dates";

/**
 * A document's lifecycle as the admin sees it: Draft → Scheduled(at) → Published.
 * Mirrors `backend/src/domain/document.rs::Lifecycle`; the backend enforces the
 * transitions, this only shapes requests and converts times for inputs.
 */

export type DocStatus = "draft" | "scheduled" | "published";

export const DOC_STATUSES: DocStatus[] = ["draft", "scheduled", "published"];

export function parseDocStatus(value: string): DocStatus {
  return (DOC_STATUSES as string[]).includes(value) ? (value as DocStatus) : "draft";
}

/** The status and time a save sends. A schedule time is only sent with `scheduled`. */
export function lifecycleRequest(
  status: DocStatus,
  scheduleInput: string,
): { status: DocStatus; scheduled_at: string | null } {
  if (status !== "scheduled") return { status, scheduled_at: null };
  return { status, scheduled_at: isoFromLocalInput(scheduleInput) };
}


/** A stored RFC 3339 time as a local local date-and-time value (`YYYY-MM-DDTHH:mm`). */
export function localInputFromIso(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${twoDigits(d.getMonth() + 1)}-${twoDigits(d.getDate())}T${twoDigits(d.getHours())}:${twoDigits(d.getMinutes())}`;
}

/** A local local date-and-time value as RFC 3339, or `null` when empty or invalid. */
export function isoFromLocalInput(value: string): string | null {
  if (!value.trim()) return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}
