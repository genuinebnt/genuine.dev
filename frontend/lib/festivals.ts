import type { MakeCostume } from "./festival/costume";

/**
 * Which festivals the site dresses up for, and when (Settings → Festivals). Mirrors `backend/src/domain/festivals.rs`.
 * The drawings themselves are in `lib/festival/`, and a page loads one only while its festival is on.
 */
export const FESTIVALS = ["christmas", "new_year"] as const;
export type Festival = (typeof FESTIVALS)[number];

/** `from` and `to` are days of any year, as `MM-DD`; both are part of it, and it may run over New Year. */
export type Season = { on: boolean; from: string; to: string };
export type FestivalSettings = { on: boolean; animation: boolean; seasons: Record<Festival, Season> };

export const DEFAULT_FESTIVALS: FestivalSettings = {
  on: true,
  animation: true,
  seasons: {
    christmas: { on: true, from: "12-01", to: "12-26" },
    new_year: { on: true, from: "12-27", to: "01-03" },
  },
};

export const FESTIVAL_NAME: Record<Festival, string> = { christmas: "Christmas", new_year: "New Year" };

const COSTUMES: Record<Festival, () => Promise<MakeCostume>> = {
  christmas: () => import("./festival/christmas").then((m) => m.christmas),
  new_year: () => import("./festival/newYear").then((m) => m.newYear),
};
export const loadCostume = (festival: Festival) => COSTUMES[festival]();

/** A leap year, so 29 February is a day like any other. */
const YEAR = 2024;
const DAYS_IN_YEAR = 366;

/** Days since 1 January; `NaN` for anything that is not a day. */
export function dayOfYear(monthDay: string): number {
  const [, month, day] = /^(\d\d)-(\d\d)$/.exec(monthDay) ?? [];
  const date = new Date(Date.UTC(YEAR, Number(month) - 1, Number(day)));
  if (date.getUTCMonth() !== Number(month) - 1) return NaN;
  return (date.getTime() - Date.UTC(YEAR, 0, 1)) / 86_400_000;
}
export const monthDay = (day: Date) => `${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
/** How many days pass from one to the other, going forward over New Year if need be. */
export const daysUntil = (from: string, to: string) => (dayOfYear(to) - dayOfYear(from) + DAYS_IN_YEAR) % DAYS_IN_YEAR;
export const seasonLength = ({ from, to }: Season) => daysUntil(from, to) + 1;
export const isInSeason = (season: Season, today: string) => daysUntil(season.from, today) < seasonLength(season);

/** The festival that shows on a day. Where two overlap the shorter one does: a holiday inside a season. */
export function festivalOn(settings: FestivalSettings, today: string): Festival | null {
  if (!settings.on) return null;
  const inSeason = FESTIVALS.filter((festival) => settings.seasons[festival].on && isInSeason(settings.seasons[festival], today));
  return inSeason.sort((a, b) => seasonLength(settings.seasons[a]) - seasonLength(settings.seasons[b]))[0] ?? null;
}

export type YearPart = { festival: Festival; from: number; days: number };
/** The twelve months from the first of this one, cut where the festival that shows changes. `from` is in days from there. */
export function yearAhead(settings: FestivalSettings, today: string): YearPart[] {
  const first = dayOfYear(`${today.slice(0, 2)}-01`);
  const parts: YearPart[] = [];
  for (let i = 0; i < DAYS_IN_YEAR; i++) {
    const day = new Date(Date.UTC(YEAR, 0, 1 + ((first + i) % DAYS_IN_YEAR)));
    const festival = festivalOn(settings, day.toISOString().slice(5, 10));
    const last = parts.at(-1);
    if (last && last.festival === festival && last.from + last.days === i) last.days++;
    else if (festival) parts.push({ festival, from: i, days: 1 });
  }
  return parts;
}

const PREVIEW_KEY = "festivalPreview";
/** The address that shows a festival on the site in one tab, whatever the day. */
export const previewAddress = (festival: Festival) => `/?festival=${festival}`;

/** The festival this tab was opened to look at, or `none` for the plain site. It lasts until the tab is closed. */
export function previewedFestival(): Festival | "none" | null {
  const isPreview = (value: string | null): value is Festival | "none" => value === "none" || (FESTIVALS as readonly string[]).includes(value ?? "");
  try {
    const asked = new URLSearchParams(location.search).get("festival");
    if (isPreview(asked)) sessionStorage.setItem(PREVIEW_KEY, asked);
    const kept = sessionStorage.getItem(PREVIEW_KEY);
    return isPreview(kept) ? kept : null;
  } catch {
    return null;
  }
}
