import { MOVING, SCENERY_NAME, SHOWERS, inYear, isLongSeason, isWorld, nextSpan, outfitOn, partsOf, type Day, type Festival, type FestivalSettings, type MovingFestival, type Outfit, type Span, type Scenery } from "../../../../lib/festivals";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** By its number from 0; it may run on into the next year. */
export const monthName = (month: number) => MONTHS[month % 12];

export const dayWords = (day: Day) => `${partsOf(day).day} ${monthName(partsOf(day).month - 1)}`;

/** "1 to 26 Dec", "27 Dec to 3 Jan", "Lyrids, 22 to 23 Apr". */
export function spanWords(span: Span | null): string {
  if (!span) return "No dates";
  const { first, last, shower } = span;
  const isOneMonth = partsOf(first).month === partsOf(last).month;
  const days = first === last ? dayWords(first) : `${isOneMonth ? partsOf(first).day : dayWords(first)} to ${dayWords(last)}`;
  return shower ? `${SHOWERS[shower].name}, ${days}` : days;
}

/** What the calendar on file has for one year of a festival that moves, before any correction. */
export const writtenDay = (festival: MovingFestival, year: number) => (MOVING[festival].days as Record<number, string>)[year];
export const writtenDayWords = (festival: MovingFestival, year: number) => dayWords(inYear(year, writtenDay(festival, year)));

/** What a festival is doing today: on now, some days off, or nothing worth a word. */
export function statusWords(settings: FestivalSettings, festival: Festival, today: Day): { text: string; now: boolean } {
  const span = nextSpan(settings.seasons, festival, today);
  if (!settings.on || !settings.seasons[festival].on || !span) return { text: "", now: false };
  if (isLongSeason(festival) && settings.between !== "seasons") return { text: settings.between === "turns" ? "worlds instead" : isWorld(settings.between) ? `${SCENERY_NAME[settings.between]} instead` : "not shown", now: false };
  if (outfitOn(settings, today) === festival) return { text: "on now", now: true };
  if (span.first <= today) return { text: "behind a shorter one", now: false };
  const days = span.first - today;
  return { text: days === 1 ? "tomorrow" : `in ${days} days`, now: false };
}

/** What the bar of the year says about the days no holiday has. */
export function betweenWords(between: Scenery): string {
  if (isWorld(between)) return `Holidays keep their days. ${SCENERY_NAME[between]} has the rest.`;
  if (between === "turns") return "Holidays keep their days. The worlds take turns on the rest.";
  return between === "plain" ? "The gaps are the plain site. Where two overlap, the shorter one shows." : "The seasons fill the time between the holidays. The gaps are the plain site.";
}

/** Each one's own colour, for its picture's ground and its part of the year. Neighbours in the year differ. */
export const OUTFIT_COLOR: Record<Outfit | "turns", string> = {
  turns: "color-mix(in oklab, var(--vio) 50%, var(--dim))",
  quest: "color-mix(in oklab, var(--warn) 45%, var(--dim))",
  space: "color-mix(in oklab, var(--fnc) 45%, var(--dim))",
  arcade: "color-mix(in oklab, var(--grn) 40%, var(--dim))",
  neon: "color-mix(in oklab, var(--red) 40%, var(--dim))",
  sky: "color-mix(in oklab, var(--fnc) 30%, var(--dim))",
  deep: "color-mix(in oklab, var(--fnc) 60%, var(--grn))",
  ninja: "color-mix(in oklab, var(--vio) 35%, var(--dim))",
  slice: "color-mix(in oklab, var(--fnc) 50%, var(--vio))",
  tiny: "color-mix(in oklab, var(--grn) 55%, var(--fnc))",
  clockwork: "color-mix(in oklab, var(--warn) 60%, var(--dim))",
  library: "color-mix(in oklab, var(--warn) 45%, var(--vio))",
  overgrown: "color-mix(in oklab, var(--grn) 70%, var(--dim))",
  megacity: "color-mix(in oklab, var(--warn) 55%, var(--fnc))",
  christmas: "var(--grn)",
  new_year: "var(--warn)",
  winter: "var(--fnc)",
  lunar_new_year: "color-mix(in oklab, var(--red) 65%, var(--warn))",
  valentine: "var(--red)",
  spring: "color-mix(in oklab, var(--red) 50%, var(--vio))",
  easter: "var(--warn)",
  night_sky: "var(--vio)",
  autumn: "color-mix(in oklab, var(--red) 55%, var(--warn))",
  halloween: "var(--warn)",
};
