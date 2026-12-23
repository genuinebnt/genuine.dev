import { SHOWERS, festivalOn, nextSpan, partsOf, type Day, type Festival, type FestivalSettings, type Span } from "../../../../lib/festivals";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** By its number from 0; it may run on into the next year. */
export const monthName = (month: number) => MONTHS[month % 12];

export const dayWords = (day: Day) => `${partsOf(day).day} ${monthName(partsOf(day).month - 1)}`;

/** "1 to 26 Dec", "27 Dec to 3 Jan", "Lyrids, 22 to 23 Apr". */
export function spanWords(span: Span | null): string {
  if (!span) return "No nights picked";
  const { first, last, shower } = span;
  const isOneMonth = partsOf(first).month === partsOf(last).month;
  const days = first === last ? dayWords(first) : `${isOneMonth ? partsOf(first).day : dayWords(first)} to ${dayWords(last)}`;
  return shower ? `${SHOWERS[shower].name}, ${days}` : days;
}

/** What a festival is doing today: on now, some days off, or nothing worth a word. */
export function statusWords(settings: FestivalSettings, festival: Festival, today: Day): { text: string; now: boolean } {
  const span = nextSpan(settings.seasons, festival, today);
  if (!settings.on || !settings.seasons[festival].on || !span) return { text: "", now: false };
  if (festivalOn(settings, today) === festival) return { text: "on now", now: true };
  if (span.first <= today) return { text: "behind a shorter one", now: false };
  const days = span.first - today;
  return { text: days === 1 ? "tomorrow" : `in ${days} days`, now: false };
}

/** Each festival's own colour, for its picture's ground and its part of the year. Neighbours in the year differ. */
export const FESTIVAL_COLOR: Record<Festival, string> = {
  christmas: "var(--grn)",
  new_year: "var(--warn)",
  winter: "var(--fnc)",
  valentine: "var(--red)",
  spring: "color-mix(in oklab, var(--red) 50%, var(--vio))",
  easter: "var(--warn)",
  night_sky: "var(--vio)",
  autumn: "color-mix(in oklab, var(--red) 55%, var(--warn))",
  halloween: "var(--warn)",
};
