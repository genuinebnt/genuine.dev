import { dayKey, formatDay, formatTime } from "../dates";

/** What the views of Analytics share: their ranges, how they write a figure, and how they name a moment. */

export const RANGES = ["24h", "7d", "30d", "90d"] as const;
export type Range = (typeof RANGES)[number];
/** What one bar of a chart covers. */
export type Step = "hour" | "day";

/** The value of an address when it is a known one. */
export const oneOf = <T extends string>(known: readonly T[], asked: string | null): T | null => known.find((value) => value === asked) ?? null;

/** The server counts days in it while Settings names no other. */
export const browserZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** `1,234`, `24K` or `1.2M`: exact while it is short, rounded once nobody reads the digits. */
export function countText(value: number): string {
  if (value >= 9_995_000) return `${Math.round(value / 1e6)}M`;
  if (value >= 999_500) return `${(value / 1e6).toFixed(1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1000)}K`;
  return Math.round(value).toLocaleString("en-US");
}

/** `380 ms`, `2.4 s` or `3 min`. */
export function waitText(ms: number | null): string {
  if (ms === null) return "–";
  if (ms < 995) return `${Math.round(ms)} ms`;
  if (ms < 119_950) return `${(ms / 1000).toFixed(1)} s`;
  return `${Math.round(ms / 60_000)} min`;
}

/** `▲ 18%` beside a figure; `null` when there is nothing to compare with. */
export function deltaText(value: number, previous: number | null): string | null {
  if (!previous) return null;
  const change = Math.round((value / previous - 1) * 100);
  return `${change >= 0 ? "▲" : "▼"} ${Math.abs(change).toLocaleString("en-US")}%`;
}

/** The top of an axis: a round number the highest bar still fits under, whose half is round too. */
export function axisTop(highest: number): number {
  const unit = 10 ** Math.floor(Math.log10(Math.max(highest, 1)));
  return [1, 2, 4, 5, 6, 8, 10].map((step) => step * unit).find((top) => top >= highest) ?? highest;
}

/** A step with nothing in it keeps the height of the one before: the line is about the figure, not about quiet. */
export function carried(values: (number | null)[]): number[] {
  let last = values.find((value) => value !== null) ?? 0;
  return values.map((value) => (last = value ?? last));
}

/** `14:00` for an hour, `23 Dec` for a day. */
export const stepText = (at: string, step: Step) => (step === "hour" ? formatTime(at, { local: true }) : formatDay(at, { local: true }));

const DAY_MS = 86_400_000;

/** The heading over a day's lines of a log. */
export function dayHeading(at: string, now: Date): string {
  const day = dayKey(at, true);
  if (day === dayKey(now, true)) return "Today";
  if (day === dayKey(new Date(now.getTime() - DAY_MS), true)) return "Yesterday";
  return formatDay(at, { local: true, weekday: "short", year: "auto", now });
}
