import type { CSSProperties } from "react";
import { cycle, vars } from "./draw";

export type Point = readonly [number, number];

/** A cycle that starts `fraction` of the way through, so elements share one rhythm without all starting at zero. */
export const phase = (seconds: number, fraction: number): CSSProperties => cycle(seconds, -seconds * (((fraction % 1) + 1) % 1));

/** Phase that makes an animation hit its peak (`peakAt` of its own cycle, e.g. 0.5 for `a-blink`) at `when` of the shared cycle. */
export const peak = (seconds: number, peakAt: number, when: number): CSSProperties => phase(seconds, peakAt - when);

/** A packet travelling from one point to another once per cycle, `at` being its place in the cycle. */
export function Hop({ from, to, seconds, at, size = 3, look = "hot" }: { from: Point; to: Point; seconds: number; at: number; size?: number; look?: string }) {
  return <circle className={`${look} a-hop`} cx={from[0]} cy={from[1]} r={size} style={{ ...phase(seconds, at), ...vars({ "--dx": `${to[0] - from[0]}px`, "--dy": `${to[1] - from[1]}px` }) }} />;
}

export function Link({ from, to, look = "ln faint" }: { from: Point; to: Point; look?: string }) {
  return <line className={look} x1={from[0]} y1={from[1]} x2={to[0]} y2={to[1]} />;
}

/** `count` evenly spaced values from `start` to `end`, inclusive. */
export const spread = (count: number, start: number, end: number) => Array.from({ length: count }, (_, i) => (count === 1 ? (start + end) / 2 : start + (i / (count - 1)) * (end - start)));
