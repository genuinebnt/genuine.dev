/**
 * Moving several posts at once on the Calendar (board 32): push this and later posts back (M339) and spread
 * a series' unfinished parts one per week on the best slot (M338). Pure: each returns the plan to show first.
 */
import type { AdminItem, PublishingSlot } from "./admin/types";
import { dayKey, localSlot, parseDayKey, slotTimeOn } from "./publishingCalendar";

export type Move = { slug: string; title: string; from: string | null; to: string };

/** The same local wall-clock time, `days` later (so a post stays at 09:00 across a clock change). */
export function addDaysKeepingTime(iso: string, days: number): string {
  const at = new Date(iso);
  at.setDate(at.getDate() + days);
  return at.toISOString();
}

/** Every scheduled post from local day `fromKey` on, in time order, moved `days` later with its time kept. */
export function pushBack(rows: AdminItem[], fromKey: string, days: number): Move[] {
  return rows
    .filter((row) => row.status === "scheduled" && row.scheduled_at && dayKey(new Date(row.scheduled_at)) >= fromKey)
    .sort((a, b) => (a.scheduled_at as string).localeCompare(b.scheduled_at as string))
    .map((row) => ({ slug: row.slug, title: row.title, from: row.scheduled_at, to: addDaysKeepingTime(row.scheduled_at as string, days) }));
}

export type SeriesToSpread = { slug: string; name: string; parts: AdminItem[] };

/** Series with at least two drafts, each with its drafts in part order: the ones worth spreading. */
export function seriesToSpread(rows: AdminItem[]): SeriesToSpread[] {
  const bySeries = new Map<string, SeriesToSpread>();
  for (const row of rows) {
    if (row.status !== "draft" || !row.series) continue;
    const entry = bySeries.get(row.series.slug) ?? { slug: row.series.slug, name: row.series.name, parts: [] };
    entry.parts.push(row);
    bySeries.set(row.series.slug, entry);
  }
  return [...bySeries.values()]
    .filter((entry) => entry.parts.length >= 2)
    .map((entry) => ({ ...entry, parts: entry.parts.sort((a, b) => (a.series?.part ?? 0) - (b.series?.part ?? 0)) }));
}

/**
 * One part per week, the weeks counted from tomorrow: each on that week's best-slot weekday at the slot's hour, or on
 * its first day with no post when that day is taken (or there are no best slots). A day that has a post is never used.
 */
export function spreadSeries(parts: AdminItem[], slots: PublishingSlot[], todayKey: string, busyDays: Set<string>): Move[] {
  const slotWeekdays = new Set(slots.map((slot) => localSlot(slot).weekday));
  const taken = new Set(busyDays);
  const tomorrow = parseDayKey(todayKey);
  tomorrow.setDate(tomorrow.getDate() + 1);
  let cursor = tomorrow;
  const moves: Move[] = [];
  for (const part of parts) {
    const week = Array.from({ length: 7 }, (_, step) => new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + step));
    const free = week.filter((day) => !taken.has(dayKey(day)));
    const day = free.find((candidate) => slotWeekdays.size === 0 || slotWeekdays.has(candidate.getDay() || 7)) ?? free[0] ?? cursor;
    const key = dayKey(day);
    taken.add(key);
    moves.push({ slug: part.slug, title: part.title, from: null, to: slotTimeOn(key, slots) });
    cursor = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + 7);
  }
  return moves;
}
