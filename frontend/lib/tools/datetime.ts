/**
 * Dates and times typed as questions: "in 3 weeks", "days until christmas",
 * "between 2026-01-01 and 2026-03-01", "friday + 2 weeks", "3pm utc in tokyo",
 * "unix 1700000000". Calendar maths lives in `calendar.ts` and zone maths in
 * `zones.ts`; this file only reads the sentence.
 */

import {
  addDays, addMonths, daysBetween, describeSpan, dayOfYear, fromUtc, isValidDate, isoDate, isoWeek, longDate, MONTHS, spanBetween, WEEKDAYS,
  weekdayOf, type CivilDate,
} from "./calendar";
import type { ToolEnv, ToolResult } from "./types";
import { clock, instantAt, resolveZone, wallTimeIn, zoneLabel } from "./zones";

const MONTH_BY_NAME = new Map<string, number>();
MONTHS.forEach((name, index) => {
  MONTH_BY_NAME.set(name.toLowerCase(), index + 1);
  MONTH_BY_NAME.set(name.slice(0, 3).toLowerCase(), index + 1);
});
MONTH_BY_NAME.set("sept", 9);

const WEEKDAY_BY_NAME = new Map<string, number>();
WEEKDAYS.forEach((name, index) => {
  WEEKDAY_BY_NAME.set(name.toLowerCase(), index);
  WEEKDAY_BY_NAME.set(name.slice(0, 3).toLowerCase(), index);
});

/** Yearly dates people count down to; each resolves to its next occurrence. */
const HOLIDAYS: Record<string, [month: number, day: number]> = {
  christmas: [12, 25],
  "christmas day": [12, 25],
  xmas: [12, 25],
  "new year": [1, 1],
  "new years": [1, 1],
  "new year's": [1, 1],
  "new years day": [1, 1],
  halloween: [10, 31],
  valentines: [2, 14],
  "valentine's day": [2, 14],
  "valentines day": [2, 14],
};

type StepUnit = "minute" | "hour" | "day" | "week" | "month" | "year";

const STEP_UNITS: Record<string, StepUnit> = {
  minute: "minute", minutes: "minute", min: "minute", mins: "minute",
  hour: "hour", hours: "hour", hr: "hour", hrs: "hour",
  day: "day", days: "day",
  week: "week", weeks: "week",
  month: "month", months: "month",
  year: "year", years: "year",
};
const UNIT_WORDS = Object.keys(STEP_UNITS).join("|");

function todayIn(env: ToolEnv): CivilDate {
  const { year, month, day } = wallTimeIn(env.now.getTime(), env.timeZone);
  return { year, month, day };
}

function nextOccurrence(month: number, day: number, today: CivilDate): CivilDate {
  const thisYear = { year: today.year, month, day };
  return daysBetween(today, thisYear) >= 0 ? thisYear : { ...thisYear, year: today.year + 1 };
}

/** A date as people type it, or `null`. `bare` marks forms specific enough to be a date on their own. */
function parseDate(text: string, today: CivilDate): { date: CivilDate; bare: boolean } | null {
  const t = text.trim().toLowerCase().replace(/,/g, "");
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (iso) {
    const date = { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) };
    return isValidDate(date) ? { date, bare: true } : null;
  }
  if (t === "today" || t === "now") return { date: today, bare: false };
  if (t === "tomorrow") return { date: addDays(today, 1), bare: true };
  if (t === "yesterday") return { date: addDays(today, -1), bare: true };
  const holiday = HOLIDAYS[t];
  if (holiday) return { date: nextOccurrence(holiday[0], holiday[1], today), bare: false };

  const weekday = /^(?:(next|last|this)\s+)?([a-z]+)$/.exec(t);
  if (weekday && WEEKDAY_BY_NAME.has(weekday[2])) {
    const target = WEEKDAY_BY_NAME.get(weekday[2])!;
    const ahead = (target - weekdayOf(today) + 7) % 7;
    const modifier = weekday[1];
    if (modifier === "last") return { date: addDays(today, ahead === 0 ? -7 : ahead - 7), bare: true };
    // A weekday named alone is its next occurrence, today included.
    return { date: addDays(today, modifier === "next" && ahead === 0 ? 7 : ahead), bare: modifier !== undefined };
  }

  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?\s+([a-z]+)(?:\s+(\d{4}))?$/.exec(t);
  const monthFirst = /^([a-z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?$/.exec(t);
  const named = dayFirst ? { day: dayFirst[1], month: dayFirst[2], year: dayFirst[3] } : monthFirst ? { day: monthFirst[2], month: monthFirst[1], year: monthFirst[3] } : null;
  const month = named ? MONTH_BY_NAME.get(named.month) : undefined;
  if (named && month) {
    const day = Number(named.day);
    if (named.year) {
      const date = { year: Number(named.year), month, day };
      return isValidDate(date) ? { date, bare: true } : null;
    }
    const date = nextOccurrence(month, day, today);
    return isValidDate(date) ? { date, bare: false } : null;
  }
  return null;
}

function relativeTo(date: CivilDate, today: CivilDate): string {
  const days = daysBetween(today, date);
  if (days === 0) return "today";
  const count = Math.abs(days);
  const amount = `${count} day${count === 1 ? "" : "s"}`;
  return days > 0 ? `in ${amount}` : `${amount} ago`;
}

function dateResult(id: string, date: CivilDate, sub: string, today: CivilDate): ToolResult {
  return {
    id,
    kind: "date",
    title: longDate(date),
    sub,
    copy: isoDate(date),
    facts: [
      ["When", relativeTo(date, today)],
      ["ISO", isoDate(date)],
      ["Week", `${isoWeek(date)} of ${date.year}`],
      ["Day of year", String(dayOfYear(date))],
    ],
  };
}

function step(date: CivilDate, amount: number, unit: StepUnit): CivilDate | null {
  switch (unit) {
    case "day":
      return addDays(date, amount);
    case "week":
      return addDays(date, amount * 7);
    case "month":
      return addMonths(date, amount);
    case "year":
      return addMonths(date, amount * 12);
    default:
      return null;
  }
}

/** Minutes and hours only make sense from the current moment, so they are answered with a time as well as a day. */
function stepFromNow(amount: number, unit: StepUnit, env: ToolEnv): ToolResult | null {
  const minutes = unit === "minute" ? amount : unit === "hour" ? amount * 60 : null;
  if (minutes === null) return null;
  const instant = env.now.getTime() + minutes * 60_000;
  const wall = wallTimeIn(instant, env.timeZone);
  const date = { year: wall.year, month: wall.month, day: wall.day };
  const today = todayIn(env);
  return {
    id: "date:from-now",
    kind: "date",
    title: `${longDate(date)}, ${clock(wall)}`,
    sub: `${amount < 0 ? -amount : amount} ${unit}${Math.abs(amount) === 1 ? "" : "s"} ${amount < 0 ? "ago" : "from now"}`,
    copy: `${isoDate(date)} ${clock(wall)}`,
    facts: [["When", relativeTo(date, today)], ["ISO", isoDate(date)]],
  };
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

function countResult(id: string, days: number, sub: string, from: CivilDate, to: CivilDate): ToolResult {
  const [earlier, later] = days >= 0 ? [from, to] : [to, from];
  const absolute = Math.abs(days);
  return {
    id,
    kind: "date",
    title: plural(absolute, "day"),
    sub,
    copy: String(absolute),
    facts: [
      ["Weeks", `${Math.floor(absolute / 7)} weeks${absolute % 7 ? `, ${plural(absolute % 7, "day")}` : ""}`],
      ["Calendar", describeSpan(spanBetween(earlier, later))],
    ],
  };
}

// ── Sentences ────────────────────────────────────────────────────────────────

function readOffset(text: string, env: ToolEnv): ToolResult[] | null {
  const today = todayIn(env);
  let amount: number;
  let unit: StepUnit;
  let base: CivilDate | null = null;
  let sub: string;

  const ahead = new RegExp(`^in (\\d+) (${UNIT_WORDS})$`).exec(text);
  const behind = new RegExp(`^(\\d+) (${UNIT_WORDS}) ago$`).exec(text);
  const fromNow = new RegExp(`^(\\d+) (${UNIT_WORDS}) (?:from now|later|ahead)$`).exec(text);
  const relative = new RegExp(`^(\\d+) (${UNIT_WORDS}) (from|after|before) (.+)$`).exec(text);
  const arithmetic = new RegExp(`^(.+?)\\s*([+-])\\s*(\\d+) (${UNIT_WORDS})$`).exec(text);

  if (ahead || fromNow) {
    const m = (ahead ?? fromNow)!;
    amount = Number(m[1]);
    unit = STEP_UNITS[m[2]];
    sub = `${plural(amount, unit)} from now`;
  } else if (behind) {
    amount = -Number(behind[1]);
    unit = STEP_UNITS[behind[2]];
    sub = `${plural(-amount, unit)} ago`;
  } else if (relative) {
    const anchor = parseDate(relative[4], today);
    if (!anchor) return null;
    amount = relative[3] === "before" ? -Number(relative[1]) : Number(relative[1]);
    unit = STEP_UNITS[relative[2]];
    base = anchor.date;
    sub = `${plural(Math.abs(amount), unit)} ${relative[3]} ${isoDate(anchor.date)}`;
  } else if (arithmetic) {
    const anchor = parseDate(arithmetic[1], today);
    if (!anchor) return null;
    amount = arithmetic[2] === "-" ? -Number(arithmetic[3]) : Number(arithmetic[3]);
    unit = STEP_UNITS[arithmetic[4]];
    base = anchor.date;
    sub = `${isoDate(anchor.date)} ${arithmetic[2]} ${plural(Number(arithmetic[3]), unit)}`;
  } else {
    return null;
  }

  if (base === null) {
    const timed = stepFromNow(amount, unit, env);
    if (timed) return [timed];
    base = today;
  }
  const result = step(base, amount, unit);
  return result ? [dateResult("date:offset", result, sub, today)] : null;
}

function readCount(text: string, env: ToolEnv): ToolResult[] | null {
  const today = todayIn(env);
  const until = /^(?:how (?:many days|long) |days? )(?:until|till|to|since|from) (.+)$/.exec(text) ?? /^(?:until|till|since) (.+)$/.exec(text);
  if (until && !/^(?:days? )?from .+ to /.test(text)) {
    const target = parseDate(until[1], today);
    if (!target) return null;
    const days = daysBetween(today, target.date);
    return [countResult("date:count", days, `${days < 0 ? "since" : "until"} ${longDate(target.date)}`, today, target.date)];
  }
  const between = /^(?:days? )?(?:between|from)\s+(.+?)\s+(?:and|to)\s+(.+)$/.exec(text) ?? /^(\S+)\s+(?:to|until)\s+(\S+)$/.exec(text);
  if (!between) return null;
  const a = parseDate(between[1], today);
  const b = parseDate(between[2], today);
  if (!a || !b) return null;
  return [countResult("date:between", daysBetween(a.date, b.date), `${isoDate(a.date)} → ${isoDate(b.date)}`, a.date, b.date)];
}

function readWeekday(text: string, env: ToolEnv): ToolResult[] | null {
  const today = todayIn(env);
  const asked = /^(?:what )?(?:day|weekday)(?: of| is| was)?(?: the)?\s+(.+)$/.exec(text);
  if (asked) {
    const target = parseDate(asked[1], today);
    if (!target) return null;
    const base = dateResult("date:weekday", target.date, `day of the week for ${isoDate(target.date)}`, today);
    return [{ ...base, title: WEEKDAYS[weekdayOf(target.date)], copy: WEEKDAYS[weekdayOf(target.date)] }];
  }
  const week = /^(?:iso )?week(?: number| no\.?)?(?: of| for)?\s*(.*)$/.exec(text);
  if (week) {
    const target = week[1] ? parseDate(week[1], today)?.date : today;
    if (!target) return null;
    return [{ id: "date:week", kind: "date", title: `Week ${isoWeek(target)}`, sub: `ISO week of ${isoDate(target)}`, copy: String(isoWeek(target)) }];
  }
  return null;
}

function readBareDate(text: string, env: ToolEnv): ToolResult[] | null {
  const today = todayIn(env);
  if (text === "today" || text === "now" || text === "date") return [dateResult("date:today", today, "today", today)];
  const target = parseDate(text, today);
  return target?.bare ? [dateResult("date:bare", target.date, text, today)] : null;
}

function readUnix(text: string, env: ToolEnv): ToolResult[] | null {
  const m = /^(?:unix|epoch|timestamp)(?:\s+(?:time\s+)?(.+))?$/.exec(text);
  if (!m) return null;
  const argument = m[1]?.trim();
  if (!argument || argument === "now") {
    const seconds = Math.floor(env.now.getTime() / 1000);
    return [{ id: "date:unix-now", kind: "date", title: String(seconds), sub: "seconds since 1 Jan 1970 UTC, now", copy: String(seconds), facts: [["Milliseconds", String(env.now.getTime())]] }];
  }
  if (/^\d{9,14}$/.test(argument)) {
    // Thirteen digits is milliseconds, as JavaScript counts them.
    const ms = argument.length >= 12 ? Number(argument) : Number(argument) * 1000;
    const when = new Date(ms);
    const wall = { date: fromUtc(ms), time: clock({ hour: when.getUTCHours(), minute: when.getUTCMinutes() }) };
    return [{
      id: "date:unix-to-date", kind: "date", title: `${longDate(wall.date)}, ${wall.time} UTC`, sub: `unix ${argument}`, copy: when.toISOString(),
      facts: [["ISO", when.toISOString()], ["Local", `${isoDate(todayInZone(ms, env))} ${clock(wallTimeIn(ms, env.timeZone))}`]],
    }];
  }
  const date = parseDate(argument, todayIn(env));
  if (!date) return null;
  const seconds = Date.UTC(date.date.year, date.date.month - 1, date.date.day) / 1000;
  return [{ id: "date:date-to-unix", kind: "date", title: String(seconds), sub: `${isoDate(date.date)} 00:00 UTC as unix seconds`, copy: String(seconds), facts: [["Milliseconds", String(seconds * 1000)]] }];
}

function todayInZone(ms: number, env: ToolEnv): CivilDate {
  const { year, month, day } = wallTimeIn(ms, env.timeZone);
  return { year, month, day };
}

// ── Time zones ───────────────────────────────────────────────────────────────

const CLOCK_TIME = String.raw`\d{1,2}:\d{2}\s*(?:am|pm)?|\d{1,2}\s*(?:am|pm)|noon|midnight`;

function readClock(text: string): { hour: number; minute: number } | null {
  if (text === "noon") return { hour: 12, minute: 0 };
  if (text === "midnight") return { hour: 0, minute: 0 };
  const m = /^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/.exec(text);
  if (!m) return null;
  let hour = Number(m[1]);
  const minute = Number(m[2] ?? 0);
  if (m[3]) {
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (m[3] === "pm" ? 12 : 0);
  }
  return hour > 23 || minute > 59 ? null : { hour, minute };
}

function titleCase(text: string): string {
  return text.replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

function readZones(raw: string, env: ToolEnv): ToolResult[] | null {
  // "time in tokyo" and "now in tokyo" ask for the current time there.
  const text = raw.replace(/^(?:what(?:'s| is) )?(?:the )?(?:current )?time(?: is it)?(?: now)? /, "").replace(/^now /, "");
  const m = new RegExp(`^(?:(${CLOCK_TIME})\\s+)?(?:(.+?)\\s+)?(?:to|in|into)\\s+(.+)$`).exec(text);
  if (!m) return null;
  const [, timeText, sourceText, targetText] = m;
  const sourceZone = sourceText ? resolveZone(sourceText, env.timeZone) : env.timeZone;
  const targetZone = resolveZone(targetText, env.timeZone);
  if (!sourceZone || !targetZone) return null;
  const time = timeText ? readClock(timeText.trim()) : null;
  // A zone-to-zone question needs either a time or the zone it starts from; "in tokyo" alone is the current time there.
  if (!time && timeText) return null;

  const now = env.now.getTime();
  const sourceNow = wallTimeIn(now, sourceZone);
  const instant = time ? instantAt({ ...sourceNow, ...time }, sourceZone) : now;
  const source = wallTimeIn(instant, sourceZone);
  const target = wallTimeIn(instant, targetZone);
  const dayShift = daysBetween(source, target);
  const shiftNote = dayShift === 0 ? "same day" : dayShift > 0 ? `+${plural(dayShift, "day")}` : `${plural(-dayShift, "day")} earlier`;
  const label = zoneLabel(instant, targetZone);
  const title = `${clock(target)} ${label}${dayShift === 0 ? "" : ` (${shiftNote})`}`;
  return [{
    id: "zone:convert",
    kind: "zone",
    title,
    sub: `${clock(source)} ${zoneLabel(instant, sourceZone)} → ${titleCase(targetText)}`,
    copy: `${isoDate(target)} ${clock(target)} ${label}`,
    facts: [
      ["Date there", longDate(target)],
      ["Here", `${clock(source)} ${zoneLabel(instant, sourceZone)}`],
      ["Zone", targetZone],
    ],
  }];
}

/** Dates, durations and clocks. Returns `null` for anything that is not one of them. */
export function recogniseDates(raw: string, env: ToolEnv): ToolResult[] | null {
  const text = raw.trim().toLowerCase().replace(/[?]/g, "").replace(/\s+/g, " ");
  return readUnix(text, env) ?? readOffset(text, env) ?? readCount(text, env) ?? readWeekday(text, env) ?? readZones(text, env) ?? readBareDate(text, env);
}
