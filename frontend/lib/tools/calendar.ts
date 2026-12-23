import { DAY_MS, twoDigits } from "../dates";
import { plural } from "../plural";

/**
 * Calendar arithmetic on plain year-month-day values, with no clock and no time zone:
 * "today" is supplied by the caller, so the same inputs always give the same dates.
 */

export type CivilDate = { year: number; month: number; day: number };

export const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];


export function toUtc(date: CivilDate): number {
  return Date.UTC(date.year, date.month - 1, date.day);
}

export function fromUtc(ms: number): CivilDate {
  const d = new Date(ms);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() };
}

export function isValidDate({ year, month, day }: CivilDate): boolean {
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

export function addDays(date: CivilDate, days: number): CivilDate {
  return fromUtc(toUtc(date) + days * DAY_MS);
}

/** Month and year steps keep the day of month where they can and clamp to the month's end otherwise (31 Jan + 1 month = 28 Feb). */
export function addMonths(date: CivilDate, months: number): CivilDate {
  const index = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(index / 12);
  const month = (index % 12 + 12) % 12 + 1;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { year, month, day: Math.min(date.day, lastDay) };
}

export function daysBetween(from: CivilDate, to: CivilDate): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

export function weekdayOf(date: CivilDate): number {
  return new Date(toUtc(date)).getUTCDay();
}

export function isoDate({ year, month, day }: CivilDate): string {
  return `${String(year).padStart(4, "0")}-${twoDigits(month)}-${twoDigits(day)}`;
}

/** "Thu 26 Nov 2026" */
export function longDate(date: CivilDate): string {
  return `${WEEKDAYS[weekdayOf(date)].slice(0, 3)} ${date.day} ${MONTHS[date.month - 1].slice(0, 3)} ${date.year}`;
}

export function dayOfYear(date: CivilDate): number {
  return daysBetween({ year: date.year, month: 1, day: 1 }, date) + 1;
}

/** ISO 8601 week number: week 1 holds the year's first Thursday. */
export function isoWeek(date: CivilDate): number {
  const thursday = addDays(date, 3 - ((weekdayOf(date) + 6) % 7));
  return Math.floor((dayOfYear(thursday) - 1) / 7) + 1;
}

/** Years, months and days from `from` to a later `to`, as people count them ("1 year, 2 months, 3 days"). */
export function spanBetween(from: CivilDate, to: CivilDate): { years: number; months: number; days: number } {
  let months = (to.year - from.year) * 12 + (to.month - from.month);
  if (to.day < from.day) months -= 1;
  const anchor = addMonths(from, months);
  return { years: Math.floor(months / 12), months: months % 12, days: daysBetween(anchor, to) };
}

export function describeSpan({ years, months, days }: { years: number; months: number; days: number }): string {
  const part = (n: number, word: string) => (n === 0 ? null : plural(n, word));
  return [part(years, "year"), part(months, "month"), part(days, "day")].filter(Boolean).join(", ") || "0 days";
}
