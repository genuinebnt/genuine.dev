import type { MakeCostume } from "./festival/costume";

/**
 * Which festivals the site dresses up for, and when (Settings → Festivals). Mirrors `backend/src/domain/festivals.rs`.
 * The drawings themselves are in `lib/festival/`, and a page loads one only while its festival is on.
 */
export const FESTIVALS = ["christmas", "new_year", "winter", "valentine", "spring", "easter", "night_sky", "autumn", "halloween", "lunar_new_year", "onam", "holi"] as const;
export type Festival = (typeof FESTIVALS)[number];
/** The ones with the same dates every year. Easter moves with the moon, and the night sky comes out for meteor showers. */
export type YearlyFestival = Exclude<Festival, "easter" | "night_sky">;

/** `from` and `to` are days of any year, as `MM-DD`; both are part of it, and it may run over New Year. */
export type Season = { on: boolean; from: string; to: string };
/** Good Friday to Easter Monday, or from Palm Sunday on. */
export type EasterSeason = { on: boolean; lasts: "weekend" | "week" };
/** The big showers, each with the two nights it is at its best. */
export const SHOWERS = {
  quadrantids: { name: "Quadrantids", from: "01-03", to: "01-04" },
  lyrids: { name: "Lyrids", from: "04-22", to: "04-23" },
  eta_aquariids: { name: "Eta Aquariids", from: "05-06", to: "05-07" },
  perseids: { name: "Perseids", from: "08-12", to: "08-13" },
  orionids: { name: "Orionids", from: "10-21", to: "10-22" },
  leonids: { name: "Leonids", from: "11-17", to: "11-18" },
  geminids: { name: "Geminids", from: "12-13", to: "12-14" },
} as const;
export type Shower = keyof typeof SHOWERS;
export type NightSkySeason = { on: boolean; showers: Shower[] };
export type Seasons = Record<YearlyFestival, Season> & { easter: EasterSeason; night_sky: NightSkySeason };
export type FestivalSettings = { on: boolean; animation: boolean; seasons: Seasons };

export const DEFAULT_FESTIVALS: FestivalSettings = {
  on: true,
  animation: true,
  seasons: {
    christmas: { on: true, from: "12-01", to: "12-26" },
    new_year: { on: true, from: "12-27", to: "01-03" },
    winter: { on: true, from: "01-04", to: "02-28" },
    valentine: { on: true, from: "02-13", to: "02-14" },
    spring: { on: true, from: "03-20", to: "05-31" },
    easter: { on: true, lasts: "weekend" },
    night_sky: { on: true, showers: ["lyrids", "perseids", "leonids", "geminids"] },
    autumn: { on: true, from: "09-23", to: "11-30" },
    halloween: { on: true, from: "10-24", to: "10-31" },
    lunar_new_year: { on: true, from: "02-05", to: "02-20" },
    onam: { on: true, from: "09-03", to: "09-12" },
    holi: { on: true, from: "03-21", to: "03-22" },
  },
};

/** What the server sends: one that is older than the site, as in the middle of a deploy, does not know the newest festivals. */
export type SentFestivals = Omit<FestivalSettings, "seasons"> & { seasons: Partial<Seasons> };
export const withEveryFestival = (sent: SentFestivals): FestivalSettings => ({ ...sent, seasons: { ...DEFAULT_FESTIVALS.seasons, ...sent.seasons } });

export const FESTIVAL_NAME: Record<Festival, string> = {
  christmas: "Christmas",
  new_year: "New Year",
  winter: "Winter",
  valentine: "Valentine’s",
  spring: "Spring",
  easter: "Easter",
  night_sky: "Night sky",
  autumn: "Autumn",
  halloween: "Halloween",
  lunar_new_year: "Chinese New Year",
  onam: "Onam",
  holi: "Holi",
};

const COSTUMES: Record<Festival, () => Promise<MakeCostume>> = {
  christmas: () => import("./festival/christmas").then((m) => m.christmas),
  new_year: () => import("./festival/newYear").then((m) => m.newYear),
  winter: () => import("./festival/winter").then((m) => m.winter),
  valentine: () => import("./festival/valentine").then((m) => m.valentine),
  spring: () => import("./festival/spring").then((m) => m.spring),
  easter: () => import("./festival/easter").then((m) => m.easter),
  night_sky: () => import("./festival/nightSky").then((m) => m.nightSky),
  autumn: () => import("./festival/autumn").then((m) => m.autumn),
  halloween: () => import("./festival/halloween").then((m) => m.halloween),
  lunar_new_year: () => import("./festival/lunarNewYear").then((m) => m.lunarNewYear),
  onam: () => import("./festival/onam").then((m) => m.onam),
  holi: () => import("./festival/holi").then((m) => m.holi),
};
export const loadCostume = (festival: Festival) => COSTUMES[festival]();

/** A day as a whole number: days since 1 January 1970. */
export type Day = number;
const DAY_MS = 86_400_000;
const dayOf = (year: number, month: number, day: number): Day => Date.UTC(year, month - 1, day) / DAY_MS;
/** Today by the calendar of whoever is looking. */
export const today = (): Day => {
  const now = new Date();
  return dayOf(now.getFullYear(), now.getMonth() + 1, now.getDate());
};
export const partsOf = (day: Day) => {
  const date = new Date(day * DAY_MS);
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
};
/** `MM-DD` in one year. 29 February is the 28th in a year without one. */
export function inYear(year: number, monthDay: string): Day {
  const [month, day] = monthDay.split("-").map(Number);
  return Math.min(dayOf(year, month, day), dayOf(year, month + 1, 0));
}

/** Easter Sunday in the Gregorian calendar (the anonymous computus, as in Meeus, Astronomical Algorithms). */
export function easterSunday(year: number): Day {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((8 * b + 13) / 25) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return dayOf(year, Math.floor(n / 31), (n % 31) + 1);
}

/** A stretch of days a festival shows on, both ends included. `shower` says which meteors they are for. */
export type Span = { first: Day; last: Day; shower?: Shower };
export const spanLength = ({ first, last }: Span) => last - first + 1;
const holds = ({ first, last }: Span, day: Day) => first <= day && day <= last;

/** Every stretch a festival has that begins in `year`. */
function spansIn(seasons: Seasons, festival: Festival, year: number): Span[] {
  const between = (from: string, to: string): Span => {
    const first = inYear(year, from);
    const last = inYear(year, to);
    return { first, last: last < first ? inYear(year + 1, to) : last };
  };
  if (festival === "easter") {
    const sunday = easterSunday(year);
    return [{ first: sunday - (seasons.easter.lasts === "week" ? 7 : 2), last: sunday + 1 }];
  }
  if (festival === "night_sky") return seasons.night_sky.showers.map((shower) => ({ ...between(SHOWERS[shower].from, SHOWERS[shower].to), shower }));
  return [between(seasons[festival].from, seasons[festival].to)];
}
const spansAround = (seasons: Seasons, festival: Festival, day: Day): Span[] =>
  [-1, 0, 1].flatMap((years) => spansIn(seasons, festival, partsOf(day).year + years)).sort((a, b) => a.first - b.first);
/** The stretch a festival is in on a day, or else its next one. A night sky with no showers picked has none. */
export const nextSpan = (seasons: Seasons, festival: Festival, day: Day): Span | null =>
  spansAround(seasons, festival, day).find(({ last }) => day <= last) ?? null;

/** What shows on a day. Where two overlap the shorter one does: a holiday inside a season. */
function showingOn(settings: FestivalSettings, day: Day): { festival: Festival; span: Span } | null {
  if (!settings.on) return null;
  const now = FESTIVALS.filter((festival) => settings.seasons[festival].on).flatMap((festival) => {
    const span = spansAround(settings.seasons, festival, day).find((each) => holds(each, day));
    return span ? [{ festival, span }] : [];
  });
  return now.sort((a, b) => spanLength(a.span) - spanLength(b.span))[0] ?? null;
}
export const festivalOn = (settings: FestivalSettings, day: Day): Festival | null => showingOn(settings, day)?.festival ?? null;

export type YearPart = { festival: Festival; span: Span; from: number; days: number };
/** Twelve months from the first of this one, cut where the festival that shows changes. `from` is in days from there. */
export function yearAhead(settings: FestivalSettings, day: Day): { first: Day; days: number; parts: YearPart[] } {
  const { year, month } = partsOf(day);
  const first = dayOf(year, month, 1);
  const days = dayOf(year + 1, month, 1) - first;
  const parts: YearPart[] = [];
  for (let from = 0; from < days; from++) {
    const showing = showingOn(settings, first + from);
    const last = parts.at(-1);
    if (last && last.festival === showing?.festival && last.from + last.days === from) last.days++;
    else if (showing) parts.push({ ...showing, from, days: 1 });
  }
  return { first, days, parts };
}

/**
 * Names the festival on `html` before the first paint, so the page is laid out for it from the start. The server does not know the
 * reader's date, so it sends three days and the browser picks its own. Mirrors `previewedFestival`.
 */
export function festivalBootScript(settings: FestivalSettings, serverDay: Day): string {
  const days = Object.fromEntries([serverDay - 1, serverDay, serverDay + 1].map((day) => [day, festivalOn(settings, day)]));
  return `(function(){try{var n=new Date(),p=new URLSearchParams(location.search).get('festival')||sessionStorage.getItem('${PREVIEW_KEY}'),f=${JSON.stringify([...FESTIVALS, "none"])}.indexOf(p)<0?${JSON.stringify(days)}[Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())/${DAY_MS}]:p;if(f&&f!=='none')document.documentElement.dataset.festival=f;}catch(e){}})();`;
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
