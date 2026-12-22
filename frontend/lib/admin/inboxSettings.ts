import { authed } from "./client";

/** What may leave suggestions in the inbox and how many may wait (plan §21, P5; publishing, §34 W5). */
export type InboxSettings = { cap: number; routines: boolean; outside: boolean; publishing: boolean };

/** The highest cap the server accepts. */
export const INBOX_CAP_CEILING = 200;

export const adminInboxSettings = async (): Promise<InboxSettings> => (await authed("/api/admin/agent/inbox/settings")).json();

export const adminPutInboxSettings = async (settings: InboxSettings): Promise<InboxSettings> =>
  (await authed("/api/admin/agent/inbox/settings", { method: "PUT", body: JSON.stringify(settings) })).json();

/** The cap as typed: a whole number from 1 to the ceiling, or why not. */
export function readCap(text: string): { ok: true; value: number } | { ok: false; problem: string } {
  const value = Number(text.trim());
  if (!text.trim() || !Number.isInteger(value) || value < 1 || value > INBOX_CAP_CEILING) {
    return { ok: false, problem: `A whole number from 1 to ${INBOX_CAP_CEILING}.` };
  }
  return { ok: true, value };
}
