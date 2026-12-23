/**
 * The one place a date or a time becomes text (board 27, M209). Every screen asks this module, so the owner's choices in
 * Settings → Time and dates (zone, how a day is written, the clock, the first day of the week) reach all of them.
 * Mirrors `backend/src/domain/time_settings.rs`.
 *
 * A date-only value (`2026-12-20`) is a calendar day and never moves with a zone. An instant (an ISO timestamp, a
 * `Date`, epoch milliseconds) is shown in the owner's zone; with none set, public pages use UTC (every reader sees the
 * same date, and the server and browser agree) and the owner's own screens pass `local` to use the browser's zone.
 */

export type DateStyle = "day_month" | "iso";
export type WeekStart = "monday" | "sunday" | "saturday";
export type Clock = "24h" | "12h";

export type TimeSettings = {
  /** An IANA zone, or "" for each screen's own default. */
  time_zone: string;
  date_style: DateStyle;
  week_start: WeekStart;
  clock: Clock;
};

export const DEFAULT_TIME_SETTINGS: TimeSettings = { time_zone: "", date_style: "day_month", week_start: "monday", clock: "24h" };

let current: TimeSettings = DEFAULT_TIME_SETTINGS;

/** Called once per page load with what the server read, and again when the owner saves. */
export function setTimeSettings(settings: TimeSettings): void {
  current = { ...DEFAULT_TIME_SETTINGS, ...settings };
}

export const getTimeSettings = (): TimeSettings => current;

export const DAY_MS = 86_400_000;

/** "07": an hour, a minute, a day or a month as a clock and an ISO date print it. */
export const twoDigits = (n: number): string => String(n).padStart(2, "0");

export type Instant = Date | string | number;

const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

type Parts = { year: number; month: number; day: number; weekday: number; hour: number; minute: number; second: number; dateOnly: boolean };

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(zone: string | undefined): Intl.DateTimeFormat {
  const key = zone ?? "";
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-GB", {
      timeZone: zone,
      year: "numeric", month: "numeric", day: "numeric", weekday: "short",
      hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23",
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/** The zone to read an instant in: the owner's, else UTC, else the browser's when the screen is the owner's own. */
function zoneFor(local: boolean | undefined, settings: TimeSettings): string | undefined {
  if (settings.time_zone) return settings.time_zone;
  return local ? undefined : "UTC";
}

function weekdayOf(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay();
}

function partsOf(value: Instant, local: boolean | undefined, settings: TimeSettings = current): Parts | null {
  if (typeof value === "string") {
    const match = DATE_ONLY.exec(value);
    if (match) {
      const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
      return { year, month, day, weekday: weekdayOf(year, month, day), hour: 0, minute: 0, second: 0, dateOnly: true };
    }
  }
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  let zone = zoneFor(local, settings);
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = formatterFor(zone);
  } catch {
    // A zone the browser does not know falls back to what the screen did before the owner chose one.
    zone = local ? undefined : "UTC";
    formatter = formatterFor(zone);
  }
  const bag: Record<string, string> = {};
  for (const part of formatter.formatToParts(date)) bag[part.type] = part.value;
  const year = Number(bag.year);
  const month = Number(bag.month);
  const day = Number(bag.day);
  return { year, month, day, weekday: weekdayOf(year, month, day), hour: Number(bag.hour) % 24, minute: Number(bag.minute), second: Number(bag.second), dateOnly: false };
}


export type DayOptions = {
  /** Put the day of the week first. */
  weekday?: "short" | "long";
  /** `auto` leaves the year out when it is the current one. Default `never`. */
  year?: "never" | "auto" | "always";
  /** How the month reads: `short` is Dec, `long` is December. Ignored when the owner writes days as 2026-12-20. */
  month?: "short" | "long";
  /** The owner's own screen: with no zone chosen, use the browser's. */
  local?: boolean;
  /** What "this year" means for `year: "auto"`; for tests. */
  now?: Instant;
  /** Format with these choices instead of the saved ones: the settings page's live preview. */
  settings?: TimeSettings;
};

/** `Sun 20 Dec`, `20 December 2026` or `2026-12-20`, by the owner's date style. "" for a value that is not a date. */
export function formatDay(value: Instant, options: DayOptions = {}): string {
  const settings = options.settings ?? current;
  const parts = partsOf(value, options.local, settings);
  if (!parts) return "";
  const nowYear = options.year === "auto" ? (partsOf(options.now ?? new Date(), options.local, settings)?.year ?? parts.year) : parts.year;
  const showYear = options.year === "always" || (options.year === "auto" && parts.year !== nowYear);
  const weekday = options.weekday ? `${weekdayName(parts.weekday, options.weekday)} ` : "";
  if (settings.date_style === "iso") {
    // An ISO date is always whole: 12-20 on its own is not one.
    return `${weekday}${parts.year}-${twoDigits(parts.month)}-${twoDigits(parts.day)}`;
  }
  const month = options.month === "long" ? MONTHS_LONG[parts.month - 1] : MONTHS_LONG[parts.month - 1].slice(0, 3);
  return `${weekday}${parts.day} ${month}${showYear ? ` ${parts.year}` : ""}`;
}

export type TimeOptions = { local?: boolean; seconds?: boolean; settings?: TimeSettings };

/** `09:05`, or `9:05 AM` when the owner picked the 12-hour clock. */
export function formatTime(value: Instant, options: TimeOptions = {}): string {
  const settings = options.settings ?? current;
  const parts = partsOf(value, options.local, settings);
  if (!parts) return "";
  const seconds = options.seconds ? `:${twoDigits(parts.second)}` : "";
  if (settings.clock === "12h") {
    const hour = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
    return `${hour}:${twoDigits(parts.minute)}${seconds} ${parts.hour < 12 ? "AM" : "PM"}`;
  }
  return `${twoDigits(parts.hour)}:${twoDigits(parts.minute)}${seconds}`;
}

/** A wall-clock time as the owner's clock writes it: 9 and 5 become `09:05`, or `9:05 AM`. */
export function formatWallTime(hour: number, minute: number): string {
  if (current.clock === "12h") return `${hour % 12 === 0 ? 12 : hour % 12}:${twoDigits(minute)} ${hour < 12 ? "AM" : "PM"}`;
  return `${twoDigits(hour)}:${twoDigits(minute)}`;
}

/** `20 Dec · 09:05`. A date-only value has no time to show, so it is just the day. */
export function formatDateTime(value: Instant, options: DayOptions & { seconds?: boolean } = {}): string {
  const parts = partsOf(value, options.local, options.settings ?? current);
  if (!parts) return "";
  const day = formatDay(value, options);
  return parts.dateOnly ? day : `${day} · ${formatTime(value, options)}`;
}

/** `Tue`, or `Tuesday`, for the day an instant falls on in the zone it is shown in. */
export function formatWeekday(value: Instant, options: { local?: boolean; style?: "short" | "long" } = {}): string {
  const parts = partsOf(value, options.local);
  return parts ? weekdayName(parts.weekday, options.style) : "";
}

/** `December 2026` (or `Dec 2026`), or `2026-12` when the owner writes days that way. */
export function formatMonth(year: number, month: number, style: "long" | "short" = "long"): string {
  if (current.date_style === "iso") return `${year}-${twoDigits(month)}`;
  const name = MONTHS_LONG[month - 1];
  return `${style === "long" ? name : name.slice(0, 3)} ${year}`;
}

/** Just the month's name: `December` or `Dec`. */
export function monthName(month: number, style: "long" | "short" = "long"): string {
  const name = MONTHS_LONG[month - 1] ?? "";
  return style === "long" ? name : name.slice(0, 3);
}

/** `Sun` or `Sunday` for a JavaScript weekday (0 is Sunday). */
export function weekdayName(weekday: number, style: "short" | "long" = "short"): string {
  const name = WEEKDAYS_LONG[((weekday % 7) + 7) % 7];
  return style === "long" ? name : name.slice(0, 3);
}

/** The JavaScript weekday (0 is Sunday) a week starts on. */
export function weekStartDay(settings: TimeSettings = current): number {
  return { monday: 1, sunday: 0, saturday: 6 }[settings.week_start];
}

/** The seven weekdays in the order a week shows them, as JavaScript weekdays. */
export function weekOrder(settings: TimeSettings = current): number[] {
  const first = weekStartDay(settings);
  return Array.from({ length: 7 }, (_, index) => (first + index) % 7);
}

/** A weekday's column in a week that starts on the owner's day, 0 first. */
export function weekColumn(weekday: number): number {
  return (weekday - weekStartDay() + 7) % 7;
}

/** The instant's calendar day as `YYYY-MM-DD` in the zone it is shown in. */
export function dayKey(value: Instant, local?: boolean): string {
  const parts = partsOf(value, local);
  return parts ? `${parts.year}-${twoDigits(parts.month)}-${twoDigits(parts.day)}` : "";
}
