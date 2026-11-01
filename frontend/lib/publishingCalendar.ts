/**
 * The publishing Calendar's model (docs/redesign Calendar): a Monday-first month of
 * six weeks, what happens on each day, and the best reading slots in local time.
 * Pure; dates are the browser's local dates.
 */
import type { AdminItem, PublishingSlot } from "./admin/types";

export type DayKind = "published" | "scheduled" | "slot";

export type DayEvent = {
  kind: DayKind;
  slug?: string;
  title?: string;
  topic?: string;
  /** RFC 3339; set for published and scheduled events. */
  at?: string;
};

export type CalendarDay = {
  key: string;
  date: Date;
  inMonth: boolean;
  isToday: boolean;
  isPast: boolean;
  events: DayEvent[];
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

/** The Monday on or before `date`. */
export function mondayOf(date: Date): Date {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

/** A busy UTC slot as a local ISO weekday (1 = Monday) and hour. */
export function localSlot(slot: PublishingSlot): { weekday: number; hour: number } {
  // 2024-01-01 was a Monday.
  const at = new Date(Date.UTC(2024, 0, slot.weekday, slot.hour));
  return { weekday: at.getDay() || 7, hour: at.getHours() };
}

/** Published and scheduled documents keyed by local day, oldest first within a day. */
export function eventsByDay(rows: AdminItem[], topicOf: (row: AdminItem) => string): Map<string, DayEvent[]> {
  const byDay = new Map<string, DayEvent[]>();
  for (const row of rows) {
    const at = row.status === "published" ? row.published_at : row.status === "scheduled" ? row.scheduled_at : null;
    if (!at) continue;
    const key = dayKey(new Date(at));
    const event: DayEvent = {
      kind: row.status === "published" ? "published" : "scheduled",
      slug: row.slug,
      title: row.title,
      topic: topicOf(row),
      at,
    };
    byDay.set(key, [...(byDay.get(key) ?? []), event].sort((a, b) => (a.at ?? "").localeCompare(b.at ?? "")));
  }
  return byDay;
}

/**
 * Six Monday-first weeks covering `month` (0-based) of `year`. An open day from today
 * on that falls on a best-slot weekday is marked as a slot.
 */
export function monthWeeks(
  year: number,
  month: number,
  events: Map<string, DayEvent[]>,
  slots: PublishingSlot[],
  today: Date,
): CalendarWeek[] {
  const slotDays = new Set(slots.map((s) => localSlot(s).weekday));
  const todayKey = dayKey(today);
  const start = mondayOf(new Date(year, month, 1));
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
      });
    }
    weeks.push({
      number: isoWeek(days[0].date),
      days,
      planned: days.reduce((n, d) => n + d.events.filter((e) => e.kind !== "slot").length, 0),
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
