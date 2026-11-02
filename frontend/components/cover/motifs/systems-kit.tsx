import type { CSSProperties } from "react";
import { cycle, range, vars, type Draw } from "./draw";

export const box = (x: number, y: number, width: number, height: number, className = "fl", key?: string | number, style?: CSSProperties, rx = Math.min(6, height / 3)) => (
  <rect key={key} className={className} style={style} x={x} y={y} width={width} height={height} rx={rx} />
);

/** A dot that travels from one point to another and fades out, repeating every `seconds`. */
export const travel = (from: [number, number], to: [number, number], seconds: number, delay = 0, radius = 3, key?: string | number) => (
  <circle key={key} className="hot a-hop" cx={from[0]} cy={from[1]} r={radius} style={{ ...cycle(seconds, delay), ...vars({ "--dx": `${to[0] - from[0]}px`, "--dy": `${to[1] - from[1]}px` }) }} />
);

/** The same dot that goes there and comes back, without fading. */
export const shuttle = (from: [number, number], to: [number, number], seconds: number, delay = 0, radius = 3, key?: string | number) => (
  <circle key={key} className="hot a-move" cx={from[0]} cy={from[1]} r={radius} style={{ ...cycle(seconds, delay), ...vars({ "--dx": `${to[0] - from[0]}px`, "--dy": `${to[1] - from[1]}px` }) }} />
);

/** Timing for taking turns: with `a-flag`, up to four items are lit one after another in a cycle of `seconds`. */
export const turn = (index: number, seconds: number) => cycle(seconds, (index * seconds) / 4);

/** Timing that moves in `levels` discrete jumps instead of gliding, for pointers stepping over cells. */
export const stepped = (levels: number, seconds: number, delay = 0) => vars({ "--t": `${seconds}s`, "--d": `${delay}s`, "--ease": `steps(${levels}, jump-none)` });

export function shuffled(count: number, int: Draw["int"]): number[] {
  const order = range(count);
  for (let i = count - 1; i > 0; i--) {
    const j = int(0, i);
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** A square-ish wave path from `x` for `periods` periods of width `period`, high `top`, low `bottom`. */
export function squareWave(x: number, top: number, bottom: number, period: number, periods: number): string {
  let path = `M${x} ${bottom}`;
  for (let i = 0; i < periods; i++) {
    const start = x + i * period;
    path += ` L${start} ${top} L${start + period / 2} ${top} L${start + period / 2} ${bottom} L${start + period} ${bottom}`;
  }
  return path;
}
