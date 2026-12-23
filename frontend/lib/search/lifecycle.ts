/**
 * Publishing from the palette: "publish rust ownership" offers the drafts that match, "unpublish" the live ones, and
 * "schedule rust ownership friday 9am" the drafts with the time read out of the end of the phrase. Each change goes
 * through the same request as the Library's buttons and reports in the same Undo toast.
 */

import type { AdminItem } from "../admin/types";
import { adminChangeLifecycle, adminRestoreLifecycle, failureReason } from "../admin/client";
import { formatDateTime } from "../dates";
import type { DocStatus } from "../lifecycle";
import { relativeTime } from "../library";
import { showToast, showUndoToast } from "../toast";
import { fuzzyMatch } from "./fuzzy";
import type { LifecycleVerb } from "./intent";
import type { Command } from "./palette";

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MAX_ROWS = 4;
const DEFAULT_HOUR = 9;

/** "9am", "9:30", "14:30", "9:30pm" as minutes into the day; a bare number is not a time. */
function minutesOfDay(token: string): number | null {
  const match = /^(\d{1,2})(?::(\d{2}))?(am|pm)?$/.exec(token);
  if (!match || (!match[2] && !match[3])) return null;
  let hour = Number(match[1]);
  const minute = Number(match[2] ?? 0);
  if (match[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (match[3] === "pm" ? 12 : 0);
  }
  return hour > 23 || minute > 59 ? null : hour * 60 + minute;
}

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/**
 * The time spoken at the end of a phrase ("… tomorrow 9am", "… on friday", "… in 3 days"), and the words before it.
 * The day is today unless named, the time 9:00 unless given; a moment that has already passed reads as nothing.
 */
export function parseWhen(text: string, now: Date): { title: string; at: Date } | null {
  const words = text.trim().split(/\s+/).filter(Boolean);
  let minutes: number | null = null;
  let day: Date | null = null;
  let exact: Date | null = null;
  const today = startOfDay(now);
  const daysFromToday = (days: number) => new Date(today.getFullYear(), today.getMonth(), today.getDate() + days);

  for (;;) {
    const last = words[words.length - 1]?.toLowerCase();
    if (!last) break;
    const time: number | null = minutes === null ? minutesOfDay(last) : null;
    if (time !== null) {
      minutes = time;
      words.pop();
      if (words[words.length - 1]?.toLowerCase() === "at") words.pop();
      continue;
    }
    if (day !== null || exact !== null) break;
    const weekday = WEEKDAYS.indexOf(last);
    if (last === "today" || last === "tomorrow" || weekday >= 0) {
      day = last === "today" ? today : last === "tomorrow" ? daysFromToday(1) : daysFromToday(((weekday - today.getDay() + 7) % 7) || 7);
      words.pop();
      if (["on", "next"].includes(words[words.length - 1]?.toLowerCase() ?? "")) words.pop();
      continue;
    }
    const count = Number(words[words.length - 2]);
    if (/^(day|days|hour|hours)$/.test(last) && Number.isInteger(count) && count > 0 && words[words.length - 3]?.toLowerCase() === "in") {
      if (last.startsWith("hour")) exact = new Date(now.getTime() + count * 3_600_000);
      else day = daysFromToday(count);
      words.splice(-3);
      continue;
    }
    break;
  }

  if (day === null && exact === null && minutes === null) return null;
  const from = day ?? today;
  const at = exact ?? new Date(from.getFullYear(), from.getMonth(), from.getDate(), 0, minutes ?? DEFAULT_HOUR * 60);
  return at.getTime() > now.getTime() ? { title: words.join(" "), at } : null;
}

const PAST: Record<LifecycleVerb, string> = { publish: "Published", unpublish: "Moved to draft:", schedule: "Scheduled" };
/** "Fri 25 Dec · 09:00": when something will go live, as it is read back. */
export const whenText = (at: Date | string): string => formatDateTime(at, { weekday: "short", local: true });

/** The documents that can be given a time and whose title `words` finds, best match first; all of them for no words, last edited first. */
export function schedulable(items: AdminItem[], words: string): AdminItem[] {
  const open = items.filter((item) => appliesTo("schedule", item.status));
  if (!words.trim()) return open.sort((a, b) => b.updated_at.localeCompare(a.updated_at));
  return open
    .flatMap((item) => {
      const match = fuzzyMatch(words, item.title);
      return match ? [{ item, score: match.score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}

const LABEL: Record<LifecycleVerb, string> = { publish: "Publish", unpublish: "Unpublish", schedule: "Schedule" };

/** What a verb may be applied to: a draft or scheduled document is published or given a time, a live one unpublished. */
function appliesTo(verb: LifecycleVerb, status: DocStatus): boolean {
  return verb === "unpublish" ? status === "published" : status !== "published";
}

export type ApplyLifecycle = (item: AdminItem, next: DocStatus, at: string | null) => void;

/** The documents `request.text` names that the verb can be applied to, as commands that apply it. */
export function lifecycleCommands(request: { verb: LifecycleVerb; text: string }, items: AdminItem[], now: Date, apply: ApplyLifecycle): Command[] {
  const when = request.verb === "schedule" ? parseWhen(request.text, now) : null;
  if (request.verb === "schedule" && !when) return [];
  const words = when ? when.title : request.text;
  if (!words) return [];

  return items
    .filter((item) => appliesTo(request.verb, item.status))
    .flatMap((item) => {
      const match = fuzzyMatch(words, item.title);
      return match ? [{ item, score: match.score }] : [];
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ROWS)
    .map(({ item }): Command => {
      const next: DocStatus = request.verb === "publish" ? "published" : request.verb === "schedule" ? "scheduled" : "draft";
      const at = when ? when.at.toISOString() : null;
      return {
        id: `change-${request.verb}-${item.slug}`,
        section: "change",
        label: `${LABEL[request.verb]} “${item.title}”`,
        sub: when ? whenText(when.at) : `${item.status} · edited ${relativeTime(item.updated_at, now)}`,
        run: () => apply(item, next, at),
      };
    });
}

/** Applies a change and reports it with Undo, which puts the document back as it was. `askPublish` is the question asked before one goes live. */
export const applyLifecycle = async (
  item: AdminItem,
  next: DocStatus,
  at: string | null,
  askPublish: (items: AdminItem[]) => Promise<{ email: boolean } | null>,
) => {
  const answer = next === "published" ? await askPublish([item]) : { email: true };
  if (!answer) return;
  await adminChangeLifecycle(item.slug, next, at, answer).then(
    () => {
      const verb = next === "published" ? "publish" : next === "scheduled" ? "schedule" : "unpublish";
      showUndoToast(`${PAST[verb]} “${item.title}”`, () => adminRestoreLifecycle(item).then(() => undefined));
    },
    (error: unknown) => showToast({ tone: "error", text: "That didn't work", detail: failureReason(error, "Try it from the Library.") }),
  );
};
