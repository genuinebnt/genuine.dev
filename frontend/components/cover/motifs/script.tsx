import type { CSSProperties, ReactNode } from "react";
import { range } from "./draw";

/**
 * Scripted motion for covers that tell a sequence (a sort, a search, a collection). Each element
 * gets a CSS keyframe built from its own stops; every element shares one cycle length, so the
 * story stays in step. Still pure CSS: time-based, stilled by reduced motion, paused off-screen.
 * Reduced motion shows each element's pose at `rest` (the end of the story) via plain attributes.
 */

/** One moment of an element's motion. `at` is the share of the cycle, 0 to 1; offsets are in drawing units from where the element is drawn. */
export type Stop = { at: number; x?: number; y?: number; sx?: number; sy?: number; o?: number };

/** Spread onto an element that also carries the `a-s` class. */
export type Playback = { style: CSSProperties; opacity: number; transform?: string };

export type Point = { x: number; y: number };

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
const trim = (value: number) => +value.toFixed(2);

/** Stops sorted in time and strictly increasing, so two moments at one instant stay a jump rather than merging. */
function normalise(stops: Stop[]): Stop[] {
  const sorted = stops.map((stop) => ({ ...stop, at: clamp01(stop.at) })).sort((a, b) => a.at - b.at);
  const result: Stop[] = [];
  for (const stop of sorted) {
    const previous = result[result.length - 1];
    result.push(previous && stop.at <= previous.at ? { ...stop, at: previous.at + 0.00002 } : stop);
  }
  if (result[0].at > 0) result.unshift({ ...result[0], at: 0 });
  if (result[result.length - 1].at < 1) result.push({ ...result[result.length - 1], at: 1 });
  return result;
}

function sample(stops: Stop[], at: number): Required<Omit<Stop, "at">> {
  const after = stops.findIndex((stop) => stop.at >= at);
  const next = stops[after === -1 ? stops.length - 1 : after];
  const before = stops[Math.max(0, (after === -1 ? stops.length - 1 : after) - 1)];
  const span = next.at - before.at;
  const mix = span > 0 ? clamp01((at - before.at) / span) : 1;
  const blend = (a = 0, b = 0) => a + (b - a) * mix;
  return { x: blend(before.x, next.x), y: blend(before.y, next.y), sx: blend(before.sx ?? 1, next.sx ?? 1), sy: blend(before.sy ?? 1, next.sy ?? 1), o: blend(before.o ?? 1, next.o ?? 1) };
}

const hash = (text: string) => {
  let value = 5381;
  for (let i = 0; i < text.length; i++) value = ((value * 33) ^ text.charCodeAt(i)) >>> 0;
  return value.toString(36);
};

/** Collects the keyframes one cover needs; render `sheet()` once beside the elements. */
export class Script {
  private readonly rules = new Map<string, string>();

  constructor(private readonly seconds: number) {}

  play(stops: Stop[], options: { ease?: string; rest?: number } = {}): Playback {
    const ordered = normalise(stops);
    const body = ordered.map(({ at, x = 0, y = 0, sx = 1, sy = 1, o = 1 }) => `${(Math.min(at, 1) * 100).toFixed(3)}%{transform:translate(${trim(x)}px,${trim(y)}px) scale(${trim(sx)},${trim(sy)});opacity:${trim(o)}}`).join("");
    const name = `cvk${hash(body)}`;
    this.rules.set(name, `@keyframes ${name}{${body}}`);
    const rest = sample(ordered, options.rest ?? 0.86);
    return {
      style: { animationName: name, "--t": `${this.seconds}s`, "--d": "0s", ...(options.ease ? { "--ease": options.ease } : {}) } as CSSProperties,
      opacity: trim(rest.o),
      transform: rest.x || rest.y ? `translate(${trim(rest.x)} ${trim(rest.y)})` : undefined,
    };
  }

  /** Rendered as a component so it reads the rules only once the whole drawing has been built. */
  sheet(): ReactNode {
    return <Keyframes script={this} />;
  }

  css(): string {
    return [...this.rules.values()].join("");
  }
}

function Keyframes({ script }: { script: Script }) {
  return <style>{script.css()}</style>;
}

/** The cycle's usual shape: a scene builds up from 0.06, holds, and fades out by 0.96 before restarting. */
export const SCENE_START = 0.06;
export const SCENE_END = 0.86;

/** Visible from `from` to `to`, fading in and out. */
export const during = (from: number, to: number, fade = 0.025): Stop[] => [{ at: 0, o: 0 }, { at: from, o: 0 }, { at: from + fade, o: 1 }, { at: to, o: 1 }, { at: to + fade, o: 0 }];

/** Visible for a brief moment around `at`. */
export const blip = (at: number, width = 0.05): Stop[] => during(at, at + width, 0.012);

/** Visible from `from` until the scene fades out. */
export const staysFrom = (from: number): Stop[] => during(from, 0.93, 0.025);

/** Always visible except for the scene's closing fade and opening fade-in. */
export const scene: Stop[] = during(0.0, 0.93, 0.03);

/** When the `index`th of `count` steps happens, spread evenly across the scene. */
export const step = (index: number, count: number, from = SCENE_START + 0.03, to = SCENE_END - 0.04) => from + ((to - from) * index) / Math.max(1, count);

/** The moments (as shares of the cycle) a mover along `points` reaches each one, spread by distance between `from` and `to`. */
export function arrivals(points: Point[], from = SCENE_START, to = SCENE_END): number[] {
  const lengths = points.slice(1).map((point, i) => Math.hypot(point.x - points[i].x, point.y - points[i].y) || 0.001);
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let elapsed = 0;
  return [from, ...lengths.map((length) => from + ((to - from) * (elapsed += length)) / total)];
}

/** Stops moving an element along `points` (the first is where it is drawn) between `from` and `to`, then holding and fading. */
export function travel(points: Point[], from = SCENE_START, to = SCENE_END): Stop[] {
  const times = arrivals(points, from, to);
  const stops: Stop[] = [{ at: 0, x: 0, y: 0, o: 0 }];
  points.forEach((point, i) => stops.push({ at: times[i], x: point.x - points[0].x, y: point.y - points[0].y, o: 1 }));
  const last = stops[stops.length - 1];
  stops.push({ at: Math.min(0.93, to + 0.04), x: last.x, y: last.y, o: 1 }, { at: 0.97, x: last.x, y: last.y, o: 0 });
  return stops;
}

/** Where an element sits in one snapshot of a rearrangement; `undefined` for absent. */
export type Placement = Point | undefined;

/**
 * Moves elements between successive arrangements (a sort's swaps, a heap's sift, a cache's reorder).
 * `snapshots[k][i]` is where element `i` sits after step `k`. Returns each element's drawn position
 * (where it first appears) and the playback that carries it through every arrangement.
 */
export function choreograph(script: Script, snapshots: Placement[][], from = SCENE_START, to = SCENE_END) {
  const count = snapshots[0].length;
  const last = snapshots.length - 1;
  const timeOf = (k: number) => from + ((to - from) * k) / Math.max(1, last);
  return Array.from({ length: count }, (_, i) => {
    const firstSeen = snapshots.findIndex((snapshot) => snapshot[i]);
    const base = snapshots[firstSeen][i] as Point;
    let held = base;
    const stops: Stop[] = [];
    snapshots.forEach((snapshot, k) => {
      const here = snapshot[i];
      if (here) held = here;
      stops.push({ at: timeOf(k), x: held.x - base.x, y: held.y - base.y, o: here ? 1 : 0 });
      const next = snapshots[k + 1]?.[i];
      if (k < last && here && next && (next.x !== here.x || next.y !== here.y)) stops.push({ at: timeOf(k) + (timeOf(k + 1) - timeOf(k)) * 0.35, x: held.x - base.x, y: held.y - base.y, o: 1 });
    });
    const end = stops[stops.length - 1];
    return { base, play: script.play([{ at: 0, x: stops[0].x, y: stops[0].y, o: 0 }, ...stops, { at: 0.93, x: end.x, y: end.y, o: end.o }, { at: 1, x: end.x, y: end.y, o: 0 }]) };
  });
}

/** A row of slots with a free lane above it; `slot(i)` is where the `i`th item sits. */
export type FrontRow = { slot: (index: number) => Point; lane: number };

/**
 * Plays a row that always takes its next item in front: `trace[k]` lists the items' ids after step `k`, front first.
 * Each step has three moves, so nothing crosses anything: the item leaves the row (up into the lane, or out of it for good),
 * the others close up along the row while it travels above them, and it comes down into the free first slot.
 */
export function moveToFront(script: Script, trace: number[][], { slot, lane }: FrontRow, from = SCENE_START, to = SCENE_END) {
  const count = Math.max(...trace.flat()) + 1;
  const front = slot(0);
  return range(count).map((id) => {
    const base = { x: slot(Math.max(0, trace[0].indexOf(id))).x, y: front.y };
    const stops: Stop[] = [];
    const put = (at: number, x: number, y: number, o: number) => stops.push({ at, x: x - base.x, y: y - base.y, o });
    put(0, base.x, base.y, 0);
    put(from, trace[0].includes(id) ? base.x : front.x, trace[0].includes(id) ? base.y : lane, trace[0].includes(id) ? 1 : 0);
    trace.slice(1).forEach((order, k) => {
      const start = from + ((to - from) * k) / (trace.length - 1);
      const share = (to - from) / (trace.length - 1);
      const [lifted, moved, landed] = [start + share * 0.4, start + share * 0.72, start + share * 0.92];
      const was = trace[k].indexOf(id);
      const now = order.indexOf(id);
      if (was < 0 && now < 0) return;
      const here = was < 0 ? front : slot(was);
      const taken = now === 0 && was !== 0;
      if (was >= 0) put(start + share * 0.15, here.x, here.y, 1);
      else put(start + share * 0.15, front.x, lane, 0);
      if (taken) put(lifted, here.x, lane, 1);
      else put(lifted, here.x, here.y, now < 0 ? 0 : 1);
      if (now < 0) return;
      put(moved, slot(now).x, taken ? lane : slot(now).y, 1);
      put(landed, slot(now).x, slot(now).y, 1);
    });
    const end = stops[stops.length - 1];
    return { base, play: script.play([...stops, { ...end, at: 0.93 }, { ...end, at: 0.97, o: 0 }]) };
  });
}

/** The accesses behind a `moveToFront` row: a hit takes any item but the first, a miss brings a new one and drops the last. */
export function recentUse(capacity: number, accesses: number, int: (min: number, max: number) => number): number[][] {
  const trace = [range(capacity)];
  let created = capacity;
  for (let k = 0; k < accesses; k++) {
    const order = [...trace[k]];
    const taken = int(0, 2) > 0 ? order.splice(int(1, capacity - 1), 1)[0] : created++;
    trace.push([taken, ...order].slice(0, capacity));
  }
  return trace;
}
