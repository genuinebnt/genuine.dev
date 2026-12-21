import { authed } from "./admin/client";
import { toLocalInput } from "./editor/publishing";

/** The bar above public pages and its switches. Mirrors `backend/src/domain/site_notice.rs`. */
export type NoticeTone = "info" | "warning";

export type SiteNotice = {
  enabled: boolean;
  message: string;
  tone: NoticeTone;
  /** An ISO moment after which the bar is gone, or `null` for no end. */
  ends_at: string | null;
  read_only_during_deploy: boolean;
};

export const DEFAULT_SITE_NOTICE: SiteNotice = { enabled: false, message: "", tone: "info", ends_at: null, read_only_during_deploy: false };

export const NOTICE_LIMIT = 200;

/** What readers are told: no switches, only the words, the tone and when it ends. */
export type PublicNotice = { message: string; tone: NoticeTone; ends_at: string | null };

/** A notice is still showing unless its end moment has passed, which the server decided at render time and the browser rechecks. */
export function isShowing(notice: PublicNotice, now: number): boolean {
  return notice.ends_at === null || Date.parse(notice.ends_at) > now;
}

/** One key per wording and end, so a changed notice is shown again to a reader who closed the old one. */
export const dismissalKey = (notice: PublicNotice): string => `${notice.tone}|${notice.ends_at ?? ""}|${notice.message}`;

export async function fetchSiteNotice(): Promise<SiteNotice> {
  return { ...DEFAULT_SITE_NOTICE, ...((await (await authed("/api/admin/site-notice")).json()) as Partial<SiteNotice>) };
}

/** Rejects with the server's reason (an empty message while switched on, one over the limit). */
export async function saveSiteNotice(notice: SiteNotice): Promise<void> {
  await authed("/api/admin/site-notice", { method: "PUT", body: JSON.stringify(notice) });
}

/** The end moment as the date-time field holds it (browser zone, `YYYY-MM-DDTHH:mm`); empty for none. */
export const endToField = (iso: string | null): string => (iso ? toLocalInput(new Date(iso)) : "");

/** The moment a field value names in the browser's zone; `null` when empty or not a date. */
export function fieldToEnd(value: string): string | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}
