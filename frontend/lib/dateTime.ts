import { parseIsoDate, toIsoDate } from "./calendar";

/** A `YYYY-MM-DDTHH:mm` local value split into its date and time halves ("" when missing). */
export function splitLocalInput(value: string): { date: string; time: string } {
  const [date = "", time = ""] = value.split("T");
  return { date: parseIsoDate(date) ? date : "", time: parseTime(time) ?? "" };
}

export function joinLocalInput(date: string, time: string): string {
  return date ? `${date}T${time || DEFAULT_TIME}` : "";
}

export const DEFAULT_TIME = "09:00";

/** "9:5", "930", "09:30" → "09:05" / "09:30"; null when it is not a time of day. */
export function parseTime(text: string): string | null {
  const match = /^(\d{1,2}):?(\d{2})?$/.exec(text.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2] ?? 0);
  if (hours > 23 || minutes > 59) return null;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Moves a time by `deltaMinutes`, wrapping past midnight. */
export function stepTime(time: string, deltaMinutes: number): string {
  const parsed = parseTime(time) ?? DEFAULT_TIME;
  const [hours, minutes] = parsed.split(":").map(Number);
  const total = (((hours * 60 + minutes + deltaMinutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Calendar date `deltaDays` from an ISO date, across month and year ends. */
export function shiftDate(iso: string, deltaDays: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const moved = new Date(parsed.year, parsed.month - 1, parsed.day + deltaDays);
  return toIsoDate(moved.getFullYear(), moved.getMonth() + 1, moved.getDate());
}

/** Same day of the month `deltaMonths` away, clamped to the shorter month (31 Jan + 1 → 28/29 Feb). */
export function shiftMonth(iso: string, deltaMonths: number): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  const target = new Date(parsed.year, parsed.month - 1 + deltaMonths, 1);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  return toIsoDate(target.getFullYear(), target.getMonth() + 1, Math.min(parsed.day, lastDay));
}

/** The chosen value as the chip shows it, "Tue 22 Dec · 09:00" (the year only when it is not this one); "" when there is none. */
export function chipLabel(value: string, now: Date): string {
  const { date, time } = splitLocalInput(value.includes("T") ? value : `${value}T`);
  const parsed = parseIsoDate(date);
  if (!parsed) return "";
  const at = new Date(parsed.year, parsed.month - 1, parsed.day);
  const parts = new Intl.DateTimeFormat("en-GB", { weekday: "short", day: "numeric", month: "short" }).formatToParts(at);
  const part = (type: string) => parts.find((piece) => piece.type === type)?.value ?? "";
  const day = `${part("weekday")} ${part("day")} ${part("month")}${parsed.year === now.getFullYear() ? "" : ` ${parsed.year}`}`;
  return value.includes("T") && time ? `${day} · ${time}` : day;
}
