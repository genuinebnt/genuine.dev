import { authed } from "./admin/client";
import { formatDay, formatTime } from "./dates";

export type AuditEvent = {
  id: string;
  at: string;
  actor: string;
  action: string;
  target: string;
  detail: { status?: number };
};

export type BlockedClient = { id: string; bucket: string; refusals: number; retry_after_seconds: number };
export type LockedClient = { id: string; retry_after_seconds: number };

export type RateLimitDashboard = {
  rate_limits: { by_bucket: { bucket: string; refusals: number }[]; blocked_now: BlockedClient[] };
  sign_in_locked: LockedClient[];
};

export type CspViolation = {
  directive: string;
  blocked_uri: string;
  document_path: string;
  count: number;
  last_seen: string;
};

export const AUDIT_PAGE = 50;

export async function fetchAuditLog(filter: { action?: string; before?: string }): Promise<AuditEvent[]> {
  const params = new URLSearchParams({ limit: String(AUDIT_PAGE) });
  if (filter.action) params.set("action", filter.action);
  if (filter.before) params.set("before", filter.before);
  return (await authed(`/api/admin/security/audit?${params}`)).json();
}

export async function fetchRateLimits(): Promise<RateLimitDashboard> {
  return (await authed("/api/admin/security/rate-limits")).json();
}

export async function releaseBlocked(id: string): Promise<void> {
  await authed("/api/admin/security/release", { method: "POST", body: JSON.stringify({ id }) });
}

export async function fetchCspViolations(): Promise<CspViolation[]> {
  return (await authed("/api/admin/security/csp")).json();
}

/** The reports under the rule they broke, the busiest rule first, and within it the most repeated address first. */
export function cspByDirective(rows: readonly CspViolation[]): { directive: string; count: number; rows: CspViolation[] }[] {
  const groups = new Map<string, CspViolation[]>();
  for (const row of rows) groups.set(row.directive, [...(groups.get(row.directive) ?? []), row]);
  return [...groups]
    .map(([directive, list]) => ({ directive, count: list.reduce((sum, row) => sum + row.count, 0), rows: list.sort((a, b) => b.count - a.count) }))
    .sort((a, b) => b.count - a.count);
}

/** `14:02:11` for today's events, `1 Nov` for older ones: the log is read newest first. */
export function eventTime(iso: string, now = new Date()): string {
  const at = new Date(iso);
  if (at.toDateString() === now.toDateString()) return formatTime(at, { local: true, seconds: true });
  return formatDay(at, { local: true });
}

/** `42 s`, `11 min`: how long until a block lifts. */
export function waitLabel(seconds: number): string {
  return seconds < 90 ? `${seconds} s` : `${Math.round(seconds / 60)} min`;
}

export type EventRow = { verb: string; path: string; who: string };

/**
 * One audit event as a log row. Admin changes read `DELETE /docs/{slug}`: the method, then the
 * route pattern's resource. The actor is a user id for the signed-in owner, which is the only
 * account there is, so it reads as "owner"; the host scripts and failed sign-ins keep their own labels.
 */
export function describeEvent(event: AuditEvent): EventRow {
  const isRoute = event.action.includes(" ");
  const [verb] = event.action.split(" ");
  const path = isRoute ? event.target.replace(/^\/api\/admin/, "") : event.target.replace(/^\/api/, "");
  const who = event.actor === "ops" || event.actor === "unknown" || event.actor === "anonymous" ? event.actor : "owner";
  return { verb, path, who };
}
