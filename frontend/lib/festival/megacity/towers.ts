import { seeded, smooth, type Pen, type Rand, type Rgb } from "../look";
import { mix } from "../paint";
import type { Mega } from "./inks";
import type { Lens } from "./lens";

/** How a tower is made to look: floors of small windows, bright floors with dark ones between, fins from foot to top, or blocks with deep joints. */
export type Skin = "windows" | "floors" | "fins" | "blocks";
/** One part of a tower, in metres: from side to side, how high it ends, and how deep it goes. */
export type Step = { from: number; to: number; top: number; deep?: number };
export type Tower = { z: number; steps: readonly Step[]; skin: Skin; seed: number; share?: number; deep?: number; foot?: number };

/** Everything far away is the colour of the air. */
const CLEAR = 2600;
/** A storey, and the least a window may measure on the picture. */
const STOREY = 4;
const SMALLEST = 1;

/** Towers as they stand in the air of the city, seen through one lens. */
export function megaTowers(mega: Mega, see: Lens) {
  const { look, light, tone, ink, pick } = mega;
  const { isLit } = look;
  const fog = (z: number) => 1 - Math.exp(-z / CLEAR);
  /** A wall that far away. `lit` says how much light falls on it, round 1. */
  const wall = (z: number, lit = 1) => {
    const d = fog(z);
    const near = ink.steel.map((v) => Math.min(255, v * lit));
    return tone(pick(0.92 - 0.34 * d, 0.2 + 0.34 * d) * (light ? 1 : 0.6 + lit * 0.4), mix(near, ink.smog, light ? d * 0.9 : d));
  };
  const strength = (z: number) => 1 - fog(z) * 0.62;
  const WARM: readonly Rgb[] = [ink.lamp, ink.lamp, ink.lamp, [255, 236, 206], ink.cyan, [255, 160, 110]];
  /** The colour of a window: lit after dark, a glint of sky by day. */
  const pane = (z: number, place: number, q: Rand): string | null => {
    const s = strength(z);
    if (!light) return isLit(place) ? `rgba(${WARM[Math.floor(q() * WARM.length)]},${(0.25 + q() * 0.65) * s})` : null;
    return isLit(place) ? `rgba(255,190,84,${0.9 * s})` : `rgba(${q() < 0.5 ? "255,255,255" : ink.line},${(q() < 0.5 ? 0.42 : 0.2) * s})`;
  };

  /** One wall: `at` turns a place on it, from 0 to 1 along and in metres up, into one on the picture. */
  const dress = (g: Pen, { z, skin, seed, share = 0.4 }: Tower, along: number, foot: number, top: number, at: (u: number, up: number) => readonly [number, number, metre: number]) => {
    const q = seeded(seed);
    const metre = at(0.5, top)[2];
    const wide = along * metre;
    if (wide < 3) return;
    const storeys = Math.max(1, Math.ceil(2.3 / (STOREY * metre)));
    const rise = STOREY * storeys;
    const lines = Math.max(2, Math.floor(wide / (skin === "fins" ? 3.2 : 2.5)));
    const dark = `rgba(${light ? ink.line : [4, 8, 16]},${(light ? 0.16 : 0.34) * strength(z)})`;
    const quad = (u: number, v: number, w: number, h: number) => {
      const [x1, y1, m1] = at(u, v);
      const [x2, y2, m2] = at(u + w, v);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.lineTo(x2, y2 + Math.max(SMALLEST, h * m2));
      g.lineTo(x1, y1 + Math.max(SMALLEST, h * m1));
      g.fill();
    };
    /** Whole parts of a tower are asleep, others are at work: light comes in patches, never as noise. */
    const busy = Array.from({ length: 9 }, () => q());
    for (let v = top - rise, row = 0; v > foot + rise; v -= rise, row++) {
      if (at(0.5, v)[1] < -6) continue;
      const zone = busy[Math.floor(row / 5) % 9];
      if (skin === "floors") {
        if (row % 3 === 2) {
          g.fillStyle = dark;
          quad(0, v, 1, rise * 0.7);
          continue;
        }
        if (zone > share + 0.2) continue;
        const from = q() * 0.3;
        const ink1 = pane(z, seed * 7 + row, q);
        if (ink1) {
          g.fillStyle = ink1;
          quad(from, v, 0.5 + q() * 0.4 - from * 0.5, rise * 0.5);
        }
        continue;
      }
      if (skin === "blocks" && row % 9 === 0) {
        g.fillStyle = dark;
        quad(0, v + rise * 0.5, 1, rise * 1.4);
        continue;
      }
      for (let i = 0; i < lines; i++) {
        const on = q() < share * (0.35 + zone * 1.3);
        const u = (i + 0.24) / lines;
        const colour = on ? pane(z, seed * 3 + i * 5 + row, q) : null;
        if (colour) g.fillStyle = colour;
        else if (skin === "fins" || q() < 0.45) g.fillStyle = dark;
        else continue;
        quad(u, v, 0.55 / lines, rise * (skin === "fins" ? 0.86 : 0.5));
      }
    }
  };

  const face = (g: Pen, colour: string | CanvasGradient, corners: readonly (readonly [number, number])[]) => {
    g.fillStyle = colour;
    g.beginPath();
    for (const [x, y] of corners) g.lineTo(x, y);
    g.fill();
  };
  /** A tower, its lowest step first. What stands in front of it is drawn after it. */
  const tower = (g: Pen, spec: Tower) => {
    const { z, steps, foot = 0, seed } = spec;
    const lines = `rgba(${light ? [255, 255, 255] : ink.smog},${(light ? 0.5 : 0.3) * strength(z)})`;
    let from = foot;
    for (const [i, step] of steps.entries()) {
      const { from: x0, to: x1, top, deep = spec.deep ?? 70 } = step;
      const z0 = z + i * 4;
      const own = { ...spec, seed: seed * 13 + i };
      const side = x0 > 0 ? x0 : x1 < 0 ? x1 : null;
      if (side !== null) {
        const back = z0 + deep;
        // By day the sun is at the left; after dark the city's own light comes from where the streets meet.
        face(g, wall(z0, light ? (side > 0 ? 1.26 : 0.8) : 1.55), [see(side, top, z0), see(side, top, back), see(side, from, back), see(side, from, z0)]);
        dress(g, own, deep * Math.abs(side / z0) * 1.0, from, top, (u, up) => {
          const at = side < 0 ? z0 + deep * (1 - u) : z0 + deep * u;
          const depth = side < 0 ? z0 + deep * u : at;
          return [...see(side, up, depth), see.metre(depth)];
        });
        // Its roof is seen only from above.
        if (see(0, top, z0)[1] > see(0, top, back)[1]) face(g, wall(z0, light ? 1.4 : 1.2), [see(x0, top, z0), see(x1, top, z0), see(x1, top, back), see(x0, top, back)]);
      }
      const [left, y] = see(x0, top, z0);
      const [right, floor] = see(x1, from, z0);
      g.fillStyle = wall(z0);
      g.fillRect(left, y, right - left, floor - y);
      dress(g, own, x1 - x0, from, top, (u, up) => [...see(x0 + (x1 - x0) * u, up, z0), see.metre(z0)]);
      g.fillStyle = lines;
      g.fillRect(left, y, right - left, 0.7);
      from = top;
    }
  };
  /** Air that lies between what is near and what is far: a band round `y`, gone `half` over and under it. */
  const veil = (g: Pen, y: number, half: number, alpha: number, x = 700, w = 740) => {
    const G = g.createLinearGradient(0, y - half, 0, y + half);
    for (let i = 0; i <= 8; i++) G.addColorStop(i / 8, `rgba(${ink.smog},${alpha * smooth(1 - Math.abs(i / 4 - 1))})`);
    g.fillStyle = G;
    g.fillRect(x, y - half, w, half * 2);
  };
  return { fog, wall, strength, pane, dress, face, tower, veil };
}
export type Towers = ReturnType<typeof megaTowers>;
