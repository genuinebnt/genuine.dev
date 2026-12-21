/**
 * The publishing Calendar's model (docs/redesign Calendar): a month of
 * six weeks, what happens on each day, and the best reading slots in local time.
 * Pure; dates are the browser's local dates.
 */
import type { AdminItem, PublishingSlot } from "./admin/types";
import type { Idea } from "./contentTools";
import { weekColumn } from "./dates";

/** What a day can hold, in the order the day's cell and card list it: posts, then due drafts, then ideas. */
export type DayKind = "published" | "scheduled" | "due" | "idea" | "slot";

export type DayEvent = {
  kind: DayKind;
  /** The post's slug; an idea has an `ideaId` instead. */
  slug?: string;
  ideaId?: string;
  title?: string;
  topic?: string;
  /** RFC 3339; set for published and scheduled events. */
  at?: string;
  /** A scheduled post that emails subscribers when it goes out. */
  notify?: boolean;
};

export type CalendarDay = {
  key: string;
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  events: DayEvent[];
  /** Empty days either side of this one when it marks a stretch with no post in it. */
  quietDays: number | null;
};

export type CalendarWeek = { number: number; days: CalendarDay[]; planned: number };

const pad = (n: number) => String(n).padStart(2, "0");

/** `YYYY-MM-DD` for a local date; the calendar's day key. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseDayKey(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(y, m - 1, d);
}

/** ISO 8601 week number. */
export function isoWeek(date: Date): number {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
}

/** The first day of the week (the owner's choice, Monday by default) on or before `date`. */
export function weekStartOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - weekColumn(d.getDay()));
  return d;
}

/** A busy UTC slot as a local ISO weekday (1 = Monday) and hour. */
export function localSlot(slot: PublishingSlot): { weekday: number; hour: number } {
  // 2024-01-01 was a Monday.
  const at = new Date(Date.UTC(2024, 0, slot.weekday, slot.hour));
  return { weekday: at.getDay() || 7, hour: at.getHours() };
}

/** A draft's own deadline, kept in its metadata as `YYYY-MM-DD`; `null` when unset or malformed. */
export function dueDateOf(row: Pick<AdminItem, "metadata">): string | null {
  const due = row.metadata.due;
  return typeof due === "string" && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null;
}

const KIND_ORDER: Record<DayKind, number> = { published: 0, scheduled: 0, due: 1, idea: 2, slot: 3 };

/**
 * Everything planned, keyed by local day: published and scheduled posts (oldest first), drafts on
 * their due date, then ideas on their target date.
 */
export function eventsByDay(
  rows: AdminItem[],
  topicOf: (row: AdminItem) => string,
  ideas: Idea[] = [],
): Map<string, DayEvent[]> {
  const byDay = new Map<string, DayEvent[]>();
  const add = (key: string, event: DayEvent) => {
    const list = [...(byDay.get(key) ?? []), event];
    list.sort((a, b) => KIND_ORDER[a.kind] - KIND_ORDER[b.kind] || (a.at ?? "").localeCompare(b.at ?? ""));
    byDay.set(key, list);
  };
  for (const row of rows) {
    const common = { slug: row.slug, title: row.title, topic: topicOf(row) };
    if (row.status === "draft") {
      const due = dueDateOf(row);
      if (due) add(due, { kind: "due", ...common });
      continue;
    }
    const at = row.status === "published" ? row.published_at : row.status === "scheduled" ? row.scheduled_at : null;
    if (at) add(dayKey(new Date(at)), { kind: row.status === "published" ? "published" : "scheduled", ...common, at, ...(row.status === "scheduled" ? { notify: row.metadata.notify !== false } : {}) });
  }
  for (const idea of ideas) {
    if (idea.target_date) add(idea.target_date, { kind: "idea", ideaId: idea.id, title: idea.title, topic: idea.topic ?? "" });
  }
  return byDay;
}

const isPost = (event: DayEvent) => event.kind === "published" || event.kind === "scheduled";

/**
 * Stretches between two posts (or the last post and the next planned one) longer than
 * `usualGapDays`, as the day to mark and how many days are empty. Past stretches are history
 * and are not marked, and a stretch with no post after it is not a gap but an empty plan.
 */
export function quietGaps(events: Map<string, DayEvent[]>, today: Date, usualGapDays: number | null): Map<string, number> {
  const threshold = usualGapDays !== null && usualGapDays > 0 ? usualGapDays : 7;
  const todayKey = dayKey(today);
  const postDays = [...events.entries()].filter(([, list]) => list.some(isPost)).map(([key]) => key).sort();
  const marks = new Map<string, number>();
  for (let i = 0; i + 1 < postDays.length; i++) {
    const from = parseDayKey(postDays[i]);
    const to = parseDayKey(postDays[i + 1]);
    const emptyDays = Math.round((to.getTime() - from.getTime()) / 86_400_000) - 1;
    if (emptyDays <= threshold || postDays[i + 1] < todayKey) continue;
    const middle = Math.ceil(emptyDays / 2);
    for (let offset = middle; offset <= emptyDays; offset++) {
      const day = new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);
      const key = dayKey(day);
      if (key >= todayKey && !events.has(key)) {
        marks.set(key, emptyDays);
        break;
      }
    }
  }
  return marks;
}

/**
 * Six weeks, from the owner's first day of the week, covering `month` (0-based) of `year`. An open day from today
 * on that falls on a best-slot weekday is marked as a slot.
 */
export function monthWeeks(
  year: number,
  month: number,
  events: Map<string, DayEvent[]>,
  slots: PublishingSlot[],
  today: Date,
  quietDays: Map<string, number> = new Map(),
): CalendarWeek[] {
  const slotDays = new Set(slots.map((s) => localSlot(s).weekday));
  const todayKey = dayKey(today);
  const start = weekStartOf(new Date(year, month, 1));
  const weeks: CalendarWeek[] = [];
  for (let w = 0; w < 6; w++) {
    const days: CalendarDay[] = [];
    for (let i = 0; i < 7; i++) {
      const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + w * 7 + i);
      const key = dayKey(date);
      const isPast = key < todayKey;
      const planned = events.get(key) ?? [];
      const isSlot = planned.length === 0 && !isPast && slotDays.has(date.getDay() || 7);
      days.push({
        key,
        date,
        inMonth: date.getMonth() === month,
        isToday: key === todayKey,
        isPast,
        events: isSlot ? [{ kind: "slot" }] : planned,
        quietDays: quietDays.get(key) ?? null,
      });
    }
    weeks.push({
      number: isoWeek(days[0].date),
      days,
      planned: days.reduce((n, d) => n + d.events.filter(isPost).length, 0),
    });
  }
  return weeks;
}

/** Consecutive months, ending this month or last, with at least one published post. */
export function publishingStreak(rows: AdminItem[], today: Date): number {
  const months = new Set(
    rows
      .filter((r) => r.kind === "post" && r.status === "published" && r.published_at)
      .map((r) => {
        const d = new Date(r.published_at as string);
        return d.getFullYear() * 12 + d.getMonth();
      }),
  );
  let cursor = today.getFullYear() * 12 + today.getMonth();
  if (!months.has(cursor)) cursor -= 1;
  let streak = 0;
  while (months.has(cursor)) {
    streak += 1;
    cursor -= 1;
  }
  return streak;
}

/** The same wall-clock time moved to another local day, as RFC 3339. */
export function moveToDay(iso: string, key: string): string {
  const from = new Date(iso);
  const to = parseDayKey(key);
  to.setHours(from.getHours(), from.getMinutes(), 0, 0);
  return to.toISOString();
}

/** A time on `key` for a draft dropped there: the day's best-slot hour, else 09:00. */
export function slotTimeOn(key: string, slots: PublishingSlot[]): string {
  const day = parseDayKey(key);
  const slot = slots.map(localSlot).find((s) => s.weekday === (day.getDay() || 7));
  day.setHours(slot?.hour ?? 9, 0, 0, 0);
  return day.toISOString();
}
