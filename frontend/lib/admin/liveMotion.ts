/** Pure helpers behind the live Analytics motion (board 27, M236 to M245). */

/** Samples `values` at `count` evenly spaced positions, so two series of different lengths can be blended. */
export function resample(values: number[], count: number): number[] {
  if (count <= 0) return [];
  if (values.length === 0) return new Array<number>(count).fill(0);
  if (values.length === 1 || count === 1) return new Array<number>(count).fill(values[0]);
  return Array.from({ length: count }, (_, i) => {
    const at = (i / (count - 1)) * (values.length - 1);
    const low = Math.floor(at);
    const high = Math.min(values.length - 1, low + 1);
    return values[low] + (values[high] - values[low]) * (at - low);
  });
}

/** Where a line is `progress` (0 to 1) of the way from `from` to `to`, whatever their lengths. */
export function blendSeries(from: number[], to: number[], progress: number): number[] {
  const start = resample(from, to.length);
  return to.map((value, i) => start[i] + (value - start[i]) * progress);
}

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);

/** A gauge's state: green until it nears its limit, then amber, then red. */
export type GaugeLevel = "ok" | "warn" | "bad";

export const GAUGE_WARN_PCT = 70;
export const GAUGE_LIMIT_PCT = 85;

export function gaugeLevel(percent: number): GaugeLevel {
  if (percent >= GAUGE_LIMIT_PCT) return "bad";
  if (percent >= GAUGE_WARN_PCT) return "warn";
  return "ok";
}

/** True when a reading moved up into a worse level, which is when the row flashes once (M242). */
export function crossedUp(previous: GaugeLevel | null, next: GaugeLevel): boolean {
  const order: GaugeLevel[] = ["ok", "warn", "bad"];
  return previous !== null && order.indexOf(next) > order.indexOf(previous);
}

/** How long after the last event the live dot still reads "busy" (board 27: Live · busy / Live · quiet). */
export const BUSY_WINDOW_MS = 60_000;

export function isBusy(lastEventAt: number | null, now: number): boolean {
  return lastEventAt !== null && now - lastEventAt < BUSY_WINDOW_MS;
}

/** The cell of the reading-hours heatmap that "now" falls in: weekday with Monday as 0, and the hour. */
export function currentHeatCell(at: Date): { day: number; hour: number } {
  return { day: (at.getDay() + 6) % 7, hour: at.getHours() };
}

/** "+3": what a figure rose by, or null when it did not rise. */
export function riseText(previous: number, next: number): string | null {
  const rise = next - previous;
  return rise > 0 ? `+${Math.round(rise).toLocaleString("en-US")}` : null;
}
