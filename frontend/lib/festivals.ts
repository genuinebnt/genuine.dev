/**
 * Which festivals the site dresses up for, and when, and what it wears between them (Settings → Festivals). Mirrors `backend/src/domain/festivals.rs`.
 * The drawings themselves are in `lib/festival/`, and a page loads one only while its festival is on.
 */
import type { Along } from "./festival/alive";
import type { Theme } from "./festival/costume";
import type { SitePage } from "./festival/sitePage";
import { DAY_MS } from "./dates";
import { layoutOff, type Themes } from "./themeChoices";
import { FESTIVALS, WORLDS, type Festival, type Outfit, type World } from "./outfits";

export { FESTIVALS, WORLDS, type Festival, type Outfit, type World };

/** The festivals that last for months. Scenery for the whole year takes their place; every other festival is a holiday and shows over it. */
export type LongSeason = "winter" | "spring" | "autumn";
export const isLongSeason = (festival: Festival): festival is LongSeason => festival === "winter" || festival === "spring" || festival === "autumn";

const CALM = ["seasons", "plain"] as const;
/** What the site can wear while no holiday is on. With `turns` the worlds follow each other by themselves (`worldOnTurn`). */
export const SCENERY = [...CALM, "turns", ...WORLDS] as const;
export type Scenery = (typeof SCENERY)[number];
/** How a picker lays them out; `turns` has a card of its own above the worlds. */
export const SCENERY_GROUPS: readonly { name: string; scenery: readonly Scenery[] }[] = [
  { name: "Calm", scenery: CALM },
  { name: "Worlds", scenery: WORLDS },
];
export const isWorld = (value: Festival | Scenery): value is World => (WORLDS as readonly string[]).includes(value);
/** When the next world has its turn. */
export const PACES = ["day", "visit", "hour"] as const;
export type Pace = (typeof PACES)[number];
/**
 * What goes by the moon. Its day is written down for each year (`before` and `after` are the days that belong to it): the rule needs a new
 * moon to the minute in one place. The owner can correct any year. ADR 2026-12-23-festival-dates-written-down says where the days came
 * from and how to add years.
 */
export const MOVING = {
  lunar_new_year: {
    day: "New Year’s Day",
    // New Year's Eve to the Lantern Festival, the fifteenth day.
    before: 1,
    after: 14,
    days: { 2027: "02-06", 2028: "01-26", 2029: "02-13", 2030: "02-03", 2031: "01-23", 2032: "02-11", 2033: "01-31", 2034: "02-19", 2035: "02-08", 2036: "01-28" },
  },
} as const satisfies Partial<Record<Festival, { day: string; before: number; after: number; days: Record<number, string> }>>;
export type MovingFestival = keyof typeof MOVING;
export const isMoving = (festival: Festival): festival is MovingFestival => festival in MOVING;
/** The ones with the same dates every year. Easter follows from the year's number, and the night sky comes out for meteor showers. */
export type YearlyFestival = Exclude<Festival, MovingFestival | "easter" | "night_sky">;

/** `from` and `to` are days of any year, as `MM-DD`; both are part of it, and it may run over New Year. */
export type Season = { on: boolean; from: string; to: string };
/** `days` has the owner's own dates, by year; every other year takes the one in `MOVING`. */
export type MovingSeason = { on: boolean; days: Record<string, string> };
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
export type Seasons = Record<YearlyFestival, Season> & Record<MovingFestival, MovingSeason> & { easter: EasterSeason; night_sky: NightSkySeason };
/**
 * `between` is what shows while no holiday is on, and `turns` how often it changes where that is `turns`. With `readers_choose` readers
 * may have others (`SceneryPick`), from the Appearance menu; without it that menu says nothing about scenery.
 */
export type FestivalSettings = { on: boolean; animation: boolean; between: Scenery; turns: Pace; readers_choose: boolean; seasons: Seasons; themes: Themes };

export const DEFAULT_FESTIVALS: FestivalSettings = {
  on: true,
  animation: true,
  between: "seasons",
  turns: "day",
  readers_choose: false,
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
    lunar_new_year: { on: true, days: {} },
  },
  themes: {},
};

/** What the server sends: one that is older than the site, as in the middle of a deploy, does not know the newest festivals. */
export type SentFestivals = Pick<FestivalSettings, "on" | "animation"> & Partial<Pick<FestivalSettings, "between" | "turns" | "readers_choose" | "themes">> & { seasons: Partial<Seasons> };
export const withEveryFestival = (sent: SentFestivals): FestivalSettings => ({ ...DEFAULT_FESTIVALS, ...sent, seasons: { ...DEFAULT_FESTIVALS.seasons, ...sent.seasons } });

export const FESTIVAL_NAME: Record<Festival, string> = {
  christmas: "Christmas",
  new_year: "New Year",
  winter: "Winter",
  lunar_new_year: "Chinese New Year",
  valentine: "Valentine’s",
  spring: "Spring",
  easter: "Easter",
  night_sky: "Night sky",
  autumn: "Autumn",
  halloween: "Halloween",
};

export const SCENERY_NAME: Record<Scenery, string> = {
  quest: "Fantasy quest",
  space: "Space opera",
  arcade: "Retro arcade",
  neon: "Neon city",
  deep: "Underwater city",
  sky: "Sky city",
  ninja: "Ninja village",
  slice: "Slice of life",
  tiny: "Tiny world",
  clockwork: "Clockwork city",
  library: "Endless library",
  overgrown: "Overgrown city",
  megacity: "Megacity",
  seasons: "Seasons",
  plain: "Plain",
  turns: "Take turns",
};
export const outfitName = (outfit: Outfit) => (isWorld(outfit) ? SCENERY_NAME[outfit] : FESTIVAL_NAME[outfit]);

const THEMES: Record<Outfit, () => Promise<Theme>> = {
  christmas: () => import("./festival/christmas").then((m) => m.christmas),
  new_year: () => import("./festival/newYear").then((m) => m.newYear),
  winter: () => import("./festival/winter").then((m) => m.winter),
  lunar_new_year: () => import("./festival/lunarNewYear").then((m) => m.lunarNewYear),
  valentine: () => import("./festival/valentine").then((m) => m.valentine),
  spring: () => import("./festival/spring").then((m) => m.spring),
  easter: () => import("./festival/easter").then((m) => m.easter),
  night_sky: () => import("./festival/nightSky").then((m) => m.nightSky),
  autumn: () => import("./festival/autumn").then((m) => m.autumn),
  halloween: () => import("./festival/halloween").then((m) => m.halloween),
  quest: () => import("./festival/quest").then((m) => m.quest),
  space: () => import("./festival/space").then((m) => m.space),
  arcade: () => import("./festival/arcade").then((m) => m.arcade),
  neon: () => import("./festival/neon").then((m) => m.neon),
  deep: () => import("./festival/deep").then((m) => m.deep),
  sky: () => import("./festival/sky").then((m) => m.sky),
  ninja: () => import("./festival/ninja").then((m) => m.ninja),
  slice: () => import("./festival/slice").then((m) => m.slice),
  tiny: () => import("./festival/tiny").then((m) => m.tiny),
  clockwork: () => import("./festival/clockwork").then((m) => m.clockwork),
  library: () => import("./festival/library").then((m) => m.library),
  overgrown: () => import("./festival/overgrown").then((m) => m.overgrown),
  megacity: () => import("./festival/megacity").then((m) => m.megacity),
};
/** A theme's drawings for one page: with the picture that only this page has, and without those of the others. */
export async function loadCostume(outfit: Outfit, page: SitePage) {
  const [theme, { forPage }] = await Promise.all([THEMES[outfit](), import("./festival/ownPage")]);
  return forPage(theme, page);
}

/** A day as a whole number: days since 1 January 1970. */
export type Day = number;
const dayOf = (year: number, month: number, day: number): Day => Date.UTC(year, month - 1, day) / DAY_MS;
/** Today by the calendar of whoever is looking. */
export const today = (now = new Date()): Day => {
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

const datesOf = (festival: MovingFestival, { days }: MovingSeason): Record<string, string> => ({ ...MOVING[festival].days, ...days });
/** The years whose day is known, from one of them on. */
export const yearsAhead = (festival: MovingFestival, from: number) => Object.keys(MOVING[festival].days).map(Number).filter((year) => year >= from);
/** The day itself in one year, or `null` past the last year that is written down. */
export function dayIn(seasons: Seasons, festival: MovingFestival, year: number): Day | null {
  const day = datesOf(festival, seasons[festival])[year];
  return day ? inYear(year, day) : null;
}
/** The days a moving festival is about, each as the date in the admin's calendar. */
export const daysOf = (seasons: Seasons, festival: MovingFestival) => Object.entries(datesOf(festival, seasons[festival])).map(([year, day]) => `${year}-${day}`);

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
  if (isMoving(festival)) {
    const day = dayIn(seasons, festival, year);
    return day === null ? [] : [{ first: day - MOVING[festival].before, last: day + MOVING[festival].after }];
  }
  return [between(seasons[festival].from, seasons[festival].to)];
}
const spansAround = (seasons: Seasons, festival: Festival, day: Day): Span[] =>
  [-1, 0, 1].flatMap((years) => spansIn(seasons, festival, partsOf(day).year + years)).sort((a, b) => a.first - b.first);
/** The stretch a festival is in on a day, or else its next one. A night sky with no showers picked has none, nor has a moving festival past its last known year. */
export const nextSpan = (seasons: Seasons, festival: Festival, day: Day): Span | null =>
  spansAround(seasons, festival, day).find(({ last }) => day <= last) ?? null;

/** A reader's own choice, where the owner lets them have one. `scenery` and `turns` are `null` until they make it: the owner's stands. */
export type SceneryPick = { scenery: Scenery | null; turns: Pace | null; holidays: boolean };
export const NO_PICK: SceneryPick = { scenery: null, turns: null, holidays: true };
/** The one that counts: a pick kept from when readers could choose does not. */
const pickThatCounts = ({ readers_choose }: FestivalSettings, pick: SceneryPick) => (readers_choose ? pick : NO_PICK);
export const sceneryOf = (settings: FestivalSettings, pick: SceneryPick): Scenery => pickThatCounts(settings, pick).scenery ?? settings.between;
export const paceOf = (settings: FestivalSettings, pick: SceneryPick): Pace => pickThatCounts(settings, pick).turns ?? settings.turns;

/** What a turn can go by besides the day: the reader's hour, and how many visits they have made (`lib/scenery.ts`). */
export type Clock = { hour: number; visit: number };
const sharedRound = (a: number, b: number): number => (b ? sharedRound(b, a % b) : a);
/** How far a day moves the round on. Where it shared a round with the number of worlds, one hour would only ever see a few of them. */
const HOUR_TURNS_A_DAY = [24, 25, 26, 27, 28, 29].find((turns) => sharedRound(turns, WORLDS.length) === 1)!;
const turnOf = (pace: Pace, day: Day, { hour, visit }: Clock) => (pace === "day" ? day : pace === "visit" ? visit : day * HOUR_TURNS_A_DAY + hour);
export const worldOnTurn = (pace: Pace, day: Day, clock: Clock): World => WORLDS[turnOf(pace, day, clock) % WORLDS.length];
export function worldOnNextTurn(pace: Pace, day: Day, { hour, visit }: Clock): World {
  const isLastHour = hour === 23;
  if (pace === "day" || (pace === "hour" && isLastHour)) return worldOnTurn(pace, day + 1, { hour: 0, visit });
  return worldOnTurn(pace, day, { hour: hour + 1, visit: visit + 1 });
}

/**
 * What shows on a day. A holiday shows over any scenery, and where two overlap the shorter one does. The seasons are scenery like the
 * others: one shows only where nothing else was picked for the time between the holidays. `turns` stands for whichever world has its turn.
 */
function showingOn(settings: FestivalSettings, day: Day, pick: SceneryPick): { outfit: Outfit | "turns"; span: Span | null } | null {
  const scenery = sceneryOf(settings, pick);
  const { holidays } = pickThatCounts(settings, pick);
  const now = FESTIVALS.filter((festival) => settings.on && settings.seasons[festival].on && (isLongSeason(festival) ? scenery === "seasons" : holidays)).flatMap((festival) => {
    const span = spansAround(settings.seasons, festival, day).find((each) => holds(each, day));
    return span ? [{ outfit: festival, span }] : [];
  });
  now.sort((a, b) => spanLength(a.span) - spanLength(b.span));
  return now[0] ?? (isWorld(scenery) || scenery === "turns" ? { outfit: scenery, span: null } : null);
}
export function outfitOn(settings: FestivalSettings, day: Day, pick = NO_PICK, clock: Clock = { hour: 0, visit: 0 }): Outfit | null {
  const outfit = showingOn(settings, day, pick)?.outfit ?? null;
  return outfit === "turns" ? worldOnTurn(paceOf(settings, pick), day, clock) : outfit;
}

/** A Monday, from which the weeks of the worlds are counted. */
const FIRST_MONDAY: Day = 4;
/**
 * How far the story in Home's scene has come on a day. A festival's runs from its first day to its last. A world's goes on by a week at a
 * time. A festival that is only being looked at, out of its season, is at its end, where most of the story is there to see.
 */
export function storyOn(settings: FestivalSettings, outfit: Outfit, day: Day): Along {
  if (isWorld(outfit)) return { weeks: Math.floor((day - FIRST_MONDAY) / 7) };
  const span = nextSpan(settings.seasons, outfit, day);
  if (!span || !holds(span, day)) return { share: 1 };
  return { share: (day - span.first) / Math.max(1, span.last - span.first) };
}

/** The first day from this one on that has no holiday, so that a reader's scenery shows again; `null` when every day of a year has one. */
export function sceneryBack(settings: FestivalSettings, day: Day, pick: SceneryPick): Day | null {
  const isHoliday = (each: Day) => {
    const outfit = outfitOn(settings, each, pick);
    return outfit !== null && !isWorld(outfit) && !isLongSeason(outfit);
  };
  for (let ahead = 0; ahead <= 366; ahead++) if (!isHoliday(day + ahead)) return day + ahead;
  return null;
}

/**
 * How often the worlds change and what can be said about it: whose turn it is, or the day from which they show again where a holiday hides
 * them. Neither is known where each reader has a count of their own.
 */
export type Turn = { pace: Pace; world: { now: World; next: World } | null; from: Day | null };
export function turnAt(settings: FestivalSettings, day: Day, pick: SceneryPick, clock: Clock): Turn {
  const pace = paceOf(settings, pick);
  const from = sceneryBack(settings, day, pick);
  return from === day ? { pace, world: { now: worldOnTurn(pace, day, clock), next: worldOnNextTurn(pace, day, clock) }, from: null } : { pace, world: null, from };
}

/** `span` is the festival's own days; scenery for the whole year has none, and the worlds that take turns are one part. */
export type YearPart = { outfit: Outfit | "turns"; span: Span | null; from: number; days: number };
/** Twelve months from the first of this one, cut where what shows changes. `from` is in days from there. */
export function yearAhead(settings: FestivalSettings, day: Day): { first: Day; days: number; parts: YearPart[] } {
  const { year, month } = partsOf(day);
  const first = dayOf(year, month, 1);
  const days = dayOf(year + 1, month, 1) - first;
  const parts: YearPart[] = [];
  for (let from = 0; from < days; from++) {
    const showing = showingOn(settings, first + from, NO_PICK);
    const last = parts.at(-1);
    if (last && last.outfit === showing?.outfit && last.from + last.days === from) last.days++;
    else if (showing) parts.push({ ...showing, from, days: 1 });
  }
  return { first, days, parts };
}

/**
 * Names what the site wears on `html` before the first paint, so the page is laid out for it from the start. The server knows neither
 * the reader's date nor their pick, so it sends three days, each as it is with the seasons and the holidays, with the holidays alone
 * and with the seasons alone. The settings go along only where readers choose, for the Appearance menu. Mirrors `outfitOn`,
 * `previewedFestival` and `clockNow`.
 */
export function festivalBootScript(settings: FestivalSettings, serverDay: Day): string {
  const { between, turns, readers_choose } = settings;
  const picks = [["seasons", true], ["plain", true], ["seasons", false]] as const;
  const days = Object.fromEntries(
    [serverDay - 1, serverDay, serverDay + 1].map((day) => [day, picks.map(([scenery, holidays]) => outfitOn({ ...settings, readers_choose: true }, day, { scenery, turns: null, holidays }))]),
  );
  const kept = (key: string) => `(function(){try{return JSON.parse(localStorage.getItem('${key}'))||{};}catch(e){return {};}})()`;
  const pick = readers_choose
    ? `window.__siteFestivals=${JSON.stringify(settings)};var r=${kept(SCENERY_PICK_KEY)};if(${JSON.stringify(SCENERY)}.indexOf(r.scenery)>=0)s=r.scenery;if(${JSON.stringify(PACES)}.indexOf(r.turns)>=0)e=r.turns;h=r.holidays!==false;`
    : "";
  const without = Object.fromEntries([...FESTIVALS, ...WORLDS].flatMap((outfit) => (layoutOff(settings.themes, outfit) ? [[outfit, layoutOff(settings.themes, outfit)]] : [])));
  const bare = Object.keys(without).length ? `f=${JSON.stringify(without)}[f];if(f)document.documentElement.dataset.festivalOff=f;` : "";
  const world =
    readers_choose || between === "turns"
      ? `if(s==='turns'){var v=e==='visit'?${kept(VISIT_KEY)}:{};s=${JSON.stringify(WORLDS)}[(e==='day'?y:e==='hour'?y*${HOUR_TURNS_A_DAY}+n.getHours():(v.count||0)+(n-v.last>${VISIT_ENDS_AFTER}?1:0))%${WORLDS.length}];}`
      : "";
  return `(function(){try{var n=new Date(),s=${JSON.stringify(between)},e=${JSON.stringify(turns)},h=true;${pick}
var f=new URLSearchParams(location.search).get('festival')||sessionStorage.getItem('${PREVIEW_KEY}');
if(${JSON.stringify(PREVIEWS)}.indexOf(f)<0){var y=Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())/${DAY_MS},d=${JSON.stringify(days)}[y];${world}
f=s==='seasons'?d&&d[h?0:2]:h&&d&&d[1]||(s==='plain'?null:s);}
if(f&&f!=='none'){document.documentElement.dataset.festival=f;${bare}}}catch(e){}})();`;
}

/** Where a reader's pick is kept (`lib/scenery.ts`). */
export const SCENERY_PICK_KEY = "sceneryPick";
/** Where a reader's visits are counted, for worlds that change with each one. */
export const VISIT_KEY = "sceneryVisit";
/** A page opened longer than this after the one before is a new visit: a phone keeps a tab for weeks, so closing it cannot be the sign. */
export const VISIT_ENDS_AFTER = 30 * 60_000;
const PREVIEW_KEY = "festivalPreview";
/** The address that shows a festival on the site in one tab, whatever the day. */
export const previewAddress = (outfit: Outfit) => `/?festival=${outfit}`;
/** Which moment a tab was opened to look at, as the reader's clock would say it: `&now=2026-12-20T17:40`. */
const PREVIEW_NOW_KEY = "festivalPreviewNow";
const PREVIEWS: readonly string[] = [...FESTIVALS, ...WORLDS, "none"];

/** What this tab was opened to look at, or `none` for the plain site. It lasts until the tab is closed. */
export function previewedFestival(): Outfit | "none" | null {
  const isPreview = (value: string | null): value is Outfit | "none" => PREVIEWS.includes(value ?? "");
  try {
    const asked = new URLSearchParams(location.search).get("festival");
    if (isPreview(asked)) sessionStorage.setItem(PREVIEW_KEY, asked);
    const kept = sessionStorage.getItem(PREVIEW_KEY);
    return isPreview(kept) ? kept : null;
  } catch {
    return null;
  }
}

/** The reader's clock, or the moment this tab was opened to look at. */
export function readerNow(): Date {
  try {
    const asked = new URLSearchParams(location.search).get("now");
    if (asked) sessionStorage.setItem(PREVIEW_NOW_KEY, asked);
    const kept = new Date(sessionStorage.getItem(PREVIEW_NOW_KEY) ?? NaN);
    return Number.isNaN(kept.getTime()) ? new Date() : kept;
  } catch {
    return new Date();
  }
}

/** A reader who picks scenery wants to see that, so a tab that was opened to look at something stops doing so. */
export function endPreview() {
  try {
    sessionStorage.removeItem(PREVIEW_KEY);
    sessionStorage.removeItem(PREVIEW_NOW_KEY);
  } catch {
    // Storage refused: then nothing was kept either.
  }
  const url = new URL(location.href);
  if (!url.searchParams.has("festival")) return;
  url.searchParams.delete("festival");
  url.searchParams.delete("now");
  history.replaceState(history.state, "", url);
}
