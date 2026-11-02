import type { ReactNode } from "react";
import { CX, WIDE_CX } from "./draw";
import type { Playback, Stop } from "./script";

/**
 * The motifs built from these helpers are authored on the narrow 240-wide canvas and drawn on the wide
 * one: every x position, width and horizontal travel is spread by `SPREAD` around the centre while
 * heights, radii and strokes stay put, so shapes widen and spread out without turning into ellipses.
 */
export const SPREAD = 1.5;
const wideX = (x: number) => WIDE_CX + (x - CX) * SPREAD;
const wideWidth = (width: number) => width * SPREAD;
/** Horizontal travel (a stop's `x`) on the wide canvas. */
export const wideTravel = (dx: number) => dx * SPREAD;

/** Spreads the x coordinates of an absolute `M`/`L`/`Q`/`C` path; each command's numbers alternate x, y. */
function widePath(d: string): string {
  return d.replace(/([MLQCZ])([^MLQCZ]*)/g, (_, command: string, numbers: string) => {
    const values = numbers.match(/-?\d*\.?\d+/g) ?? [];
    return command + values.map((value, i) => (i % 2 === 0 ? String(+wideX(+value).toFixed(2)) : value)).join(" ");
  });
}

/** A waypoint: where an actor is (x, y) and the share of the cycle (0 to 1) at which it gets there. */
export type Way = [x: number, y: number, at: number];

/**
 * Stops for an actor drawn at its first waypoint: it appears there, glides through the rest, then
 * holds until the scene fades. `leaves` makes it vanish earlier, right after its last waypoint.
 */
export function way(points: Way[], leaves?: number): Stop[] {
  const [x0, y0, t0] = points[0];
  const stops: Stop[] = [{ at: 0, o: 0 }, { at: Math.max(0.0001, t0 - 0.02), o: 0 }];
  points.forEach(([x, y, at]) => stops.push({ at, x: wideTravel(x - x0), y: y - y0, o: 1 }));
  const [lx, ly, lt] = points[points.length - 1];
  const end = leaves ?? 0.93;
  stops.push({ at: Math.max(end, lt + 0.001), x: wideTravel(lx - x0), y: ly - y0, o: 1 }, { at: Math.max(end, lt + 0.001) + 0.03, x: wideTravel(lx - x0), y: ly - y0, o: 0 });
  return stops;
}

/** Shown until `at`, then gone (and back with the next cycle). */
export const until = (at: number): Stop[] => [{ at: 0, o: 0 }, { at: 0.03, o: 1 }, { at: at, o: 1 }, { at: at + 0.02, o: 0 }];

/** Grows from nothing into place at `at`, then stays. */
export const pop = (at: number): Stop[] => [{ at: 0, o: 0, sx: 0.2, sy: 0.2 }, { at: Math.max(0.0001, at - 0.02), o: 0, sx: 0.2, sy: 0.2 }, { at: at, o: 1, sx: 1.2, sy: 1.2 }, { at: at + 0.03, o: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }];

/** Scales to `size` around its centre at `at`, and back to 1 by `back`. */
export const swell = (at: number, back: number, size = 1.5): Stop[] => [{ at: 0, o: 1 }, { at: at, o: 1 }, { at: (at + back) / 2, o: 1, sx: size, sy: size }, { at: back, o: 1 }, { at: 0.93, o: 1 }, { at: 0.97, o: 0 }];

/** Lit between `from` and `to`, dim otherwise: for a bright overlay that follows the action. */
export const glow = (from: number, to: number): Stop[] => [{ at: 0, o: 0 }, { at: from, o: 0 }, { at: from + 0.015, o: 1 }, { at: to, o: 1 }, { at: to + 0.015, o: 0 }];

type Look = { cls?: string; play?: Playback; key?: string | number };
const withPlay = (cls: string, play?: Playback) => (play ? `${cls} a-s` : cls);

export const box = (x: number, y: number, w: number, h: number, { cls = "fl", play, key }: Look = {}): ReactNode => (
  <rect key={key} className={withPlay(cls, play)} x={wideX(x)} y={y} width={wideWidth(w)} height={h} rx={Math.min(5, h / 3, wideWidth(w) / 3)} {...play} />
);

export const disc = (x: number, y: number, r: number, { cls = "fl", play, key }: Look = {}): ReactNode => (
  <circle key={key} className={withPlay(cls, play)} cx={wideX(x)} cy={y} r={r} {...play} />
);

export const line = (x1: number, y1: number, x2: number, y2: number, { cls = "ln", play, key }: Look = {}): ReactNode => (
  <line key={key} className={withPlay(cls, play)} x1={wideX(x1)} y1={y1} x2={wideX(x2)} y2={y2} {...play} />
);

export const outline = (d: string, { cls = "ln", play, key }: Look = {}): ReactNode => <path key={key} className={withPlay(cls, play)} d={widePath(d)} {...play} />;

/** A downward arrow head with its tip at (x, y); `turn` rotates it in degrees. */
export const arrow = (x: number, y: number, turn = 0, { cls = "hot", play, key }: Look = {}): ReactNode => (
  <path key={key} className={withPlay(cls, play)} d={`M${wideX(x) - 4} ${y - 7} L${wideX(x) + 4} ${y - 7} L${wideX(x)} ${y} Z`} transform={turn ? `rotate(${turn} ${wideX(x)} ${y})` : undefined} {...(play && !turn ? play : {})} />
);

/** Centres of `count` evenly spaced items across [left, right]. */
export const spread = (count: number, left: number, right: number): number[] => Array.from({ length: count }, (_, i) => left + ((right - left) * (i + 0.5)) / count);

/** The share of the cycle for the `index`th of `count` beats, between `from` and `to`. */
export const beat = (index: number, count: number, from = 0.08, to = 0.84) => from + ((to - from) * index) / Math.max(1, count);

/** Visible only in short bursts at each of `times`, each lasting `width`. */
export function pulses(times: number[], width = 0.025): Stop[] {
  const stops: Stop[] = [{ at: 0, o: 0 }];
  times.forEach((at) => stops.push({ at: at - 0.002, o: 0 }, { at, o: 1 }, { at: at + width, o: 1 }, { at: at + width + 0.004, o: 0 }));
  return stops;
}

/** Visible during each [from, to] interval and gone in between. */
export function spans(intervals: Array<[number, number]>, fade = 0.012): Stop[] {
  const stops: Stop[] = [{ at: 0, o: 0 }];
  intervals.forEach(([from, to]) => stops.push({ at: from, o: 0 }, { at: from + fade, o: 1 }, { at: to, o: 1 }, { at: to + fade, o: 0 }));
  return stops;
}
