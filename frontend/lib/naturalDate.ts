import { parseIsoDate, toIsoDate } from "./calendar";
import { parseTime } from "./dateTime";
import { twoDigits } from "./dates";

/** A date a person typed, and the time of day when they gave one (`null` keeps whatever time the field already has). */
export interface TypedWhen {
  date: string;
  time: string | null;
}

const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];

const isoOf = (date: Date) => toIsoDate(date.getFullYear(), date.getMonth() + 1, date.getDate());
const addDays = (date: Date, days: number) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
const startOfDay = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());

/** "mon", "tues", "thursday" → 0 to 6 (Sunday is 0), or -1. Three letters are enough to tell the days apart. */
function weekdayOf(word: string): number {
  if (word.length < 3 || word.length > 9) return -1;
  return WEEKDAYS.findIndex((day) => word.startsWith(day.slice(0, 3)) && (day.startsWith(word) || word === "tues" || word === "thur" || word === "thurs"));
}

function monthOf(word: string): number {
  if (word.length < 3) return -1;
  return MONTHS.findIndex((month) => month.startsWith(word) || (word === "sept" && month === "september"));
}

/** A time of day written as "9", "9:30", "9am", "9:30 pm", "21:00", "noon" or "midnight"; the text left over comes back with it. */
function takeTime(text: string): { time: string | null; rest: string } | null {
  let rest = text;
  let time: string | null = null;
  const word = /\b(noon|midnight)\b/.exec(rest);
  if (word) {
    time = word[1] === "noon" ? "12:00" : "00:00";
    rest = rest.replace(word[0], " ");
  } else {
    const meridiem = /\b(?:at\s+)?(\d{1,2})(?::(\d{2}))?\s*(am|pm|a\.m\.|p\.m\.)/.exec(rest);
    const clock = /\b(?:at\s+)?(\d{1,2}):(\d{2})\b/.exec(rest);
    const bare = /\bat\s+(\d{1,2})\b/.exec(rest);
    if (meridiem) {
      const hours = Number(meridiem[1]);
      const minutes = Number(meridiem[2] ?? 0);
      if (hours < 1 || hours > 12 || minutes > 59) return null;
      time = `${twoDigits((hours % 12) + (meridiem[3].startsWith("p") ? 12 : 0))}:${twoDigits(minutes)}`;
      rest = rest.replace(meridiem[0], " ");
    } else if (clock) {
      time = parseTime(`${clock[1]}:${clock[2]}`);
      if (!time) return null;
      rest = rest.replace(clock[0], " ");
    } else if (bare) {
      time = parseTime(`${bare[1]}:00`);
      if (!time) return null;
      rest = rest.replace(bare[0], " ");
    }
  }
  return { time, rest: rest.replace(/\s+/g, " ").trim().replace(/^at\b\s*|\s*\bat$/, "") };
}

/** The date `years`, `months` or `days` from `from`, keeping the day of the month where the month is long enough. */
function offset(from: Date, amount: number, unit: string): Date | null {
  if (/^(day|d)s?$/.test(unit)) return addDays(from, amount);
  if (/^(week|w)s?$/.test(unit)) return addDays(from, amount * 7);
  if (/^(month|mo)s?$/.test(unit)) {
    const target = new Date(from.getFullYear(), from.getMonth() + amount, 1);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    return new Date(target.getFullYear(), target.getMonth(), Math.min(from.getDate(), last));
  }
  if (/^(year|y)s?$/.test(unit)) return new Date(from.getFullYear() + amount, from.getMonth(), from.getDate());
  return null;
}

/** Which way a day with no year is read: the next one not yet past ("ahead", for scheduling), or the latest one not in the future ("back", for "since"). */
export type Looking = "ahead" | "back";

/** A calendar day if it exists (no 31 February); a year left out is chosen by `looking`. */
function dayOf(day: number, month: number, year: number | null, today: Date, looking: Looking): string | null {
  const resolved = year ?? today.getFullYear();
  if (!parseIsoDate(toIsoDate(resolved, month, day))) return null;
  const date = new Date(resolved, month - 1, day);
  if (year === null && looking === "ahead" && date < startOfDay(today)) return dayOf(day, month, resolved + 1, today, looking);
  if (year === null && looking === "back" && date > startOfDay(today)) return dayOf(day, month, resolved - 1, today, looking);
  return toIsoDate(resolved, month, day);
}

function dateOf(phrase: string, today: Date, looking: Looking): string | null {
  if (phrase === "" || phrase === "today" || phrase === "tonight" || phrase === "now") return isoOf(today);
  if (phrase === "tomorrow" || phrase === "tmrw" || phrase === "tom") return isoOf(addDays(today, 1));
  if (phrase === "yesterday") return isoOf(addDays(today, -1));
  if (phrase === "next week") return isoOf(addDays(today, 7));
  if (phrase === "next month") return isoOf(offset(today, 1, "month")!);
  if (phrase === "weekend" || phrase === "this weekend") return isoOf(addDays(today, (6 - today.getDay() + 7) % 7));

  const iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(phrase);
  if (iso) return dayOf(Number(iso[3]), Number(iso[2]), Number(iso[1]), today, looking);

  const relative = /^(?:in\s+)?(\d+)\s*([a-z]+)(?:\s+from now)?$/.exec(phrase);
  if (relative) {
    const moved = offset(today, Number(relative[1]), relative[2]);
    if (moved) return isoOf(moved);
  }

  // "next tue" is the Tuesday of next week; "tue" and "this tue" the coming one, today included.
  const weekday = /^(?:(next|this|on)\s+)?([a-z]{3,9})$/.exec(phrase);
  if (weekday && weekdayOf(weekday[2]) >= 0) {
    const target = weekdayOf(weekday[2]);
    const thisWeek = (target - today.getDay() + 7) % 7;
    if (weekday[1] !== "next") return isoOf(addDays(today, thisWeek));
    const mondayFirst = (today.getDay() + 6) % 7;
    const nextMonday = addDays(today, 7 - mondayFirst);
    return isoOf(addDays(nextMonday, (target + 6) % 7));
  }

  const dayFirst = /^(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?([a-z]{3,9})(?:\s+(\d{4}))?$/.exec(phrase);
  if (dayFirst && monthOf(dayFirst[2]) >= 0) return dayOf(Number(dayFirst[1]), monthOf(dayFirst[2]) + 1, dayFirst[3] ? Number(dayFirst[3]) : null, today, looking);
  const monthFirst = /^([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s+(\d{4}))?$/.exec(phrase);
  if (monthFirst && monthOf(monthFirst[1]) >= 0) return dayOf(Number(monthFirst[2]), monthOf(monthFirst[1]) + 1, monthFirst[3] ? Number(monthFirst[3]) : null, today, looking);

  const numeric = /^(\d{1,2})[/.](\d{1,2})(?:[/.](\d{4}))?$/.exec(phrase);
  if (numeric) return dayOf(Number(numeric[1]), Number(numeric[2]), numeric[3] ? Number(numeric[3]) : null, today, looking);
  return null;
}

/**
 * Reads what someone typed into the date field: "tomorrow 9:00", "next tue 5pm", "in 3 days", "22 dec", "dec 22 2027", "2026-12-24 18:30".
 * Dates are day-first ("3/4" is 3 April) as everywhere on the site. A weekday alone is the coming one and "next" moves it to next week;
 * a day and month with no year means the next one that has not passed, or with `looking: "back"` the latest one that is not in the future. `null` when it is not a date.
 */
export function parseWhen(input: string, now: Date, looking: Looking = "ahead"): TypedWhen | null {
  const text = input.toLowerCase().replace(/,/g, " ").replace(/\s+/g, " ").trim();
  if (!text) return null;

  const inHours = /^in\s+(\d+)\s*(hour|hr|h|minute|min|m)s?$/.exec(text);
  if (inHours) {
    const later = new Date(now.getTime() + Number(inHours[1]) * (inHours[2].startsWith("h") ? 60 : 1) * 60_000);
    return { date: isoOf(later), time: `${twoDigits(later.getHours())}:${twoDigits(later.getMinutes())}` };
  }
  if (text === "now") return { date: isoOf(now), time: `${twoDigits(now.getHours())}:${twoDigits(now.getMinutes())}` };

  const taken = takeTime(text);
  if (!taken) return null;
  const date = dateOf(taken.rest, startOfDay(now), looking);
  return date ? { date, time: taken.time } : null;
}

/** The dates the presets under the field jump to. */
export function presetDates(now: Date): { today: string; tomorrow: string; nextTuesday: string; yesterday: string; weekAgo: string } {
  const nextTuesday = parseWhen("next tue", now)!.date;
  return { today: isoOf(now), tomorrow: isoOf(addDays(now, 1)), nextTuesday, yesterday: isoOf(addDays(now, -1)), weekAgo: isoOf(addDays(now, -7)) };
}
