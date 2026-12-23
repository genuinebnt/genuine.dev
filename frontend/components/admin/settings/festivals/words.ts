import { dayOfYear, daysUntil, festivalOn, isInSeason, type Festival, type FestivalSettings, type Season } from "../../../../lib/festivals";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export const monthName = (month: number) => MONTHS[month % 12];

const split = (monthDay: string) => ({ month: Number(monthDay.slice(0, 2)), day: Number(monthDay.slice(3)) });
const dayWords = (monthDay: string) => `${split(monthDay).day} ${monthName(split(monthDay).month - 1)}`;

/** "1 to 26 Dec", "27 Dec to 3 Jan". */
export function seasonWords({ from, to }: Season): string {
  if (from === to) return dayWords(from);
  return split(from).month === split(to).month && dayOfYear(from) < dayOfYear(to) ? `${split(from).day} to ${dayWords(to)}` : `${dayWords(from)} to ${dayWords(to)}`;
}

/** What a festival is doing today: on now, some days off, or nothing worth a word. */
export function statusWords(settings: FestivalSettings, festival: Festival, today: string | null): { text: string; now: boolean } {
  const season = settings.seasons[festival];
  if (!today || !settings.on || !season.on) return { text: "", now: false };
  if (festivalOn(settings, today) === festival) return { text: "on now", now: true };
  if (isInSeason(season, today)) return { text: "behind a shorter one", now: false };
  const days = daysUntil(today, season.from);
  return { text: days === 1 ? "tomorrow" : `in ${days} days`, now: false };
}

/** Each festival's own colour, for its picture's ground and its part of the year. */
export const FESTIVAL_COLOR: Record<Festival, string> = { christmas: "var(--grn)", new_year: "var(--warn)" };
