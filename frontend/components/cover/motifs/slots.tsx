import type { CSSProperties, ReactNode } from "react";
import { cycle, vars } from "./draw";

/** A point in the 240×126 cover frame. */
export type Point = readonly [x: number, y: number];

/** Number of equal steps a sequenced animation's cycle is split into (see `_cover-art.scss`). */
export const SLOT_COUNT = 6;

type SlotKind = "leg" | "on" | "from" | "until";

/** Class and timing that make an element join a sequenced cycle of `seconds` at `slot`. */
export type SlotAnimation = { className: string; style: CSSProperties };

export const at = (kind: SlotKind, slot: number, seconds: number): SlotAnimation => ({ className: `a-${kind}-${slot}`, style: cycle(seconds) });

/** Renders the same element once per slot, for highlights that last several steps. */
export const over = (kind: SlotKind, slots: number[], seconds: number, render: (animation: SlotAnimation, slot: number) => ReactNode): ReactNode =>
  slots.map((slot) => render(at(kind, slot, seconds), slot));

/** A packet that travels `from` → `to` during `slot`. */
export function leg(slot: number, from: Point, to: Point, seconds: number, look = "hot", radius = 3, key?: string | number): ReactNode {
  const { className, style } = at("leg", slot, seconds);
  return <circle key={key} className={`${look} ${className}`} cx={from[0]} cy={from[1]} r={radius} style={{ ...style, ...vars({ "--dx": `${to[0] - from[0]}px`, "--dy": `${to[1] - from[1]}px` }) }} />;
}

export const box = (x: number, y: number, width: number, height: number, look = "fl", key?: string | number): ReactNode => (
  <rect key={key} className={look} x={x} y={y} width={width} height={height} rx={Math.min(6, height / 3)} />
);

/** Slots `first` … `last` inclusive. */
export const slotsFrom = (first: number, last: number) => Array.from({ length: last - first + 1 }, (_, i) => first + i);
