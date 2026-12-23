import type { Part } from "../costume";
import { TAU, seeded, type Look, type Pen, type Rand } from "../look";
import { winterInks } from "./inks";

type Point = readonly [number, number];
/** A crack shorter than this looks like a feather, not like ice. */
const SHORTEST = 80;

type Holder = Pick<Part, "box" | "index" | "isBare">;

/** A soft line of values from 0 to 1, about one turn for every `span`. */
function drift(q: Rand, span: number): (at: number) => number {
  const knots = Array.from({ length: 64 }, q);
  return (at) => {
    const u = Math.abs(at) / span;
    const i = Math.floor(u);
    const v = u - i;
    const soft = v * v * (3 - 2 * v);
    return knots[i % 64] * (1 - soft) + knots[(i + 1) % 64] * soft;
  };
}

/**
 * Clear lake ice, drawn after photographs of Lake Baikal: a crack is a long sheet that goes down into the ice at a slant. From above it
 * is a thin bright line where it meets the surface, and beside that a pale, streaked face that fades with depth.
 */
export function lakeIce(look: Look) {
  const { light } = look;
  const { ice, snow } = winterInks(look);
  /** The bright line at the surface, and the face under it. On a light card ice can only be seen as a tint, so both are blue there. */
  const RIM = light ? [92, 142, 196] : [226, 238, 252];
  const FACE = light ? [104, 158, 212] : [168, 206, 238];
  const STRENGTH = light ? 0.24 : 0.2;
  const ink = (rgb: readonly number[], alpha: number) => `rgba(${rgb.join()},${alpha})`;

  /** One sheet: from `from`, `length` long, heading `turn`. `deep` is how wide its face shows, `side` is the side it slants to, and it `opens` over so many pixels where it does not come in from an edge. */
  const sheet = (g: Pen, q: Rand, from: Point, turn: number, length: number, deep: number, side: number, strength = 1, opens = 0) => {
    const bend = (q() - 0.5) * 0.2;
    const wander = drift(q, 58);
    const jag = drift(q, 9);
    const width = drift(q, 40);
    const [ux, uy] = [Math.cos(turn), Math.sin(turn)];
    const [nx, ny] = [-uy * side, ux * side];
    /** A point `d` along it and `down` into the ice. What is deeper has also moved along a little, because the sheet slants. */
    const on = (d: number, down = 0): Point => {
      const u = d / length;
      const off = bend * length * u * u + (wander(d) - 0.5) * 7 * Math.min(1, d / 30) + (jag(d) - 0.5) * 1.5 + down;
      const along = d + down * 0.5;
      return [from[0] + ux * along + nx * off, from[1] + uy * along + ny * off];
    };
    /** How much of it is left: it holds its width for a while, then runs out to nothing. */
    const left = (d: number) => Math.max(0, Math.min(1, (length - d) / (length * 0.7))) ** 0.75 * (opens ? Math.min(1, d / opens) ** 0.7 : 1);
    const reach = (d: number) => deep * left(d) * (0.5 + width(d) * 0.6);
    const end = on(length);
    /** One that comes in from an edge began before it. */
    const start = opens ? 0 : -deep;
    const along = (rgb: readonly number[], alpha: number, cloudy: number) => {
      const G = g.createLinearGradient(...from, ...end);
      const n = Math.max(4, Math.round(length / 16));
      for (let i = 0; i <= n; i++) G.addColorStop(i / n, ink(rgb, alpha * strength * left((i / n) * length) * (1 - cloudy * q())));
      return G;
    };

    // The face, as veils one over another: each ends somewhere else, so it is thick at the surface and ragged in the deep.
    for (const share of [1, 0.78, 0.55, 0.34, 0.16]) {
      const foot = drift(q, 10 + share * 10);
      g.fillStyle = along(FACE, STRENGTH, 0.75);
      g.beginPath();
      for (let d = start; d <= length; d += 3) g.lineTo(...on(d));
      for (let d = length; d >= start; d -= 3) g.lineTo(...on(d, reach(d) * share * (0.7 + foot(d) * 0.55)));
      g.fill();
    }
    // Long scratches down the face, all slanting one way, and the few that catch the light.
    g.lineCap = "round";
    for (let i = 0; i < length / 3.4; i++) {
      const d = start + q() * (length * 0.92 - start);
      const w = reach(d);
      const down = q() * w * 0.7;
      const run = 5 + q() * 20;
      const bright = i % 6 === 0;
      g.strokeStyle = ink(bright ? RIM : light ? [255, 255, 255] : snow, strength * left(d) * (bright ? 0.36 : light ? 0.5 : 0.14) * (0.4 + q() * 0.6));
      g.lineWidth = bright ? 0.35 : 0.5 + q() * 0.7;
      g.beginPath();
      g.moveTo(...on(d, down));
      g.quadraticCurveTo(...on(d + run * 0.5, down + w * 0.07), ...on(d + run, Math.min(w, down + w * (0.12 + q() * 0.2))));
      g.stroke();
    }
    // Its foot shows in places, where the ice is clear all the way down.
    for (let i = 0; i < length / 60; i++) {
      const from = q() * length * 0.7;
      const run = 16 + q() * 26;
      g.strokeStyle = ink(RIM, 0.3 * strength * left(from + run));
      g.lineWidth = 0.45;
      g.beginPath();
      for (let d = from; d <= from + run; d += 3) g.lineTo(...on(d, reach(d) * 0.9));
      g.stroke();
    }
    // Where it meets the surface: a sliver, thicker and thinner as it goes.
    const thick = drift(q, 17);
    g.fillStyle = along(RIM, light ? 0.85 : 0.92, 0.35);
    g.beginPath();
    for (let d = start; d <= length; d += 2) g.lineTo(...on(d));
    for (let d = length; d >= start; d -= 2) g.lineTo(...on(d, (0.25 + thick(d) ** 2 * 1.25) * left(d) ** 0.6));
    g.fill();
    return { on };
  };

  /** A hairline that is soon gone: nearly straight, with a small turn at each flaw. */
  const hairline = (g: Pen, q: Rand, from: Point, turn: number, length: number, alpha: number, thick = 0.9) => {
    const spine: Point[] = [from];
    let heading = turn;
    for (let d = 0; d < length; ) {
      const step = Math.min(length - d, 3 + q() * length * 0.3) + 0.01;
      const [x, y] = spine[spine.length - 1];
      spine.push([x + Math.cos(heading) * step, y + Math.sin(heading) * step]);
      heading = turn + (q() - 0.5) * 0.5;
      d += step;
    }
    const n = spine.length - 1;
    const [nx, ny] = [-Math.sin(turn), Math.cos(turn)];
    const G = g.createLinearGradient(...from, ...spine[n]);
    G.addColorStop(0, ink(RIM, alpha));
    G.addColorStop(1, ink(RIM, alpha * 0.1));
    g.fillStyle = G;
    g.beginPath();
    for (const [i, [x, y]] of spine.entries()) g.lineTo(x + nx * thick * 0.5 * (1 - i / n), y + ny * thick * 0.5 * (1 - i / n));
    for (const [i, [x, y]] of [...spine.entries()].reverse()) g.lineTo(x - nx * thick * 0.5 * (1 - i / n), y - ny * thick * 0.5 * (1 - i / n));
    g.fill();
  };

  /** Air on its way up when the water froze: flat white discs, a few under each other. */
  const bubbles = (g: Pen, q: Rand, x: number, y: number, n: number) => {
    for (let i = 0; i < n; i++) {
      const [bx, by, r] = [x + i * 6 + q() * 5, y + (q() - 0.5) * 14, 0.6 + q() ** 2 * 1.9];
      g.fillStyle = ink(light ? [255, 255, 255] : snow, light ? 0.9 : 0.24);
      g.strokeStyle = ink(light ? ice : snow, light ? 0.42 : 0.4);
      g.lineWidth = 0.45;
      g.beginPath();
      g.ellipse(bx, by, r, r * 0.84, 0, 0, TAU);
      g.fill();
      g.stroke();
    }
  };

  /** The way through a card's empty places that a crack can go furthest. It comes in from an edge and never cuts a corner off. */
  const longestWay = ({ box, isBare }: Holder, q: Rand, furthest: number) => {
    let best: { from: Point; turn: number; length: number } | null = null;
    let most = 0;
    for (let i = 0; i < 90; i++) {
      const edge = q() < 0.44 ? "top" : q() < 0.62 ? "side" : "foot";
      const along = q();
      const from: Point =
        edge === "side" ? [q() < 0.75 ? box.w : 0, 8 + along * (box.h - 16)] : [box.r + 6 + along * (box.w - box.r * 2 - 12), edge === "top" ? 0 : box.h];
      const inward = edge === "top" ? Math.PI / 2 : edge === "foot" ? -Math.PI / 2 : from[0] ? Math.PI : 0;
      const turn = inward + (q() - 0.5) * 2.7;
      let length = 0;
      for (let d = 8; d <= furthest; d += 8) {
        const [x, y] = [from[0] + Math.cos(turn) * d, from[1] + Math.sin(turn) * d];
        if (x < 10 || x > box.w - 10 || y < 10 || y > box.h - 10) {
          if (d < 24) continue;
          break;
        }
        if (!isBare({ x: x - 13, y: y - 13, w: 26, h: 26 })) break;
        length = d;
      }
      // One that runs across a card reads as ice; one that stands upright in it reads as a tree.
      const suits = length * (0.35 + 0.65 * Math.abs(Math.cos(turn))) * (edge === "foot" ? 0.7 : 1);
      if (suits > most && length >= SHORTEST) [best, most] = [{ from, turn, length }, suits];
    }
    return best;
  };

  /** Long cracks through a card, where it is empty. */
  const cracks = (g: Pen, holder: Holder, seed: number) => {
    const q = seeded(seed * 71 + 13);
    const { box } = holder;
    const way = longestWay(holder, q, Math.min(330, Math.hypot(box.w, box.h) * 0.62));
    if (!way) return;
    const { from, turn, length } = way;
    const deep = Math.min(17, 5 + length * 0.055);
    const side = q() < 0.5 ? 1 : -1;
    const { on } = sheet(g, q, from, turn, length, deep, side);
    for (let i = 0; i < Math.min(3, length / 70); i++) {
      const d = length * (0.22 + q() * 0.42);
      hairline(g, q, on(d), turn + (q() < 0.5 ? 1 : -1) * (0.22 + q() * 0.3), Math.min(length * 0.3, 16 + q() * 30), light ? 0.6 : 0.5);
    }
    if (length > 120) {
      // A second, fainter one that ran beside it, deeper down.
      const [x, y] = on(length * (0.1 + q() * 0.1));
      sheet(g, q, [x, y], turn + (q() < 0.5 ? 1 : -1) * (0.13 + q() * 0.14), length * (0.42 + q() * 0.16), deep * 0.5, -side, 0.6, length * 0.2);
      const [bx, by] = on(length * 0.5);
      bubbles(g, q, bx + Math.sin(turn) * 16 * side, by - Math.cos(turn) * 16 * side, 3);
    }
  };

  /** Where a pick went in: ice crushed white, thin flakes lifted round it, short uneven cracks, powder, and parts of a ring. */
  const pickMark = (g: Pen, x: number, y: number, size: number, seed: number) => {
    const q = seeded(seed * 37 + 5);
    const lean = q() * TAU;
    const polar = (a: number, r: number): Point => [Math.cos(a) * r, Math.sin(a) * r * 0.92];
    g.save();
    g.translate(x, y);
    const arms: { a: number; long: number }[] = [];
    let a = lean;
    for (const long of [1.3, 0.46, 0.8, 0.34, 1.02, 0.56, 0.7]) {
      arms.push({ a, long: size * long * (0.85 + q() * 0.3) });
      a += 0.62 + q() * 0.56;
    }
    // Between two cracks the ice has come loose from what is under it, more in one place than in the next.
    for (const [i, { a, long }] of arms.entries()) {
      const next = arms[(i + 1) % arms.length];
      for (const share of [0.34, 0.62, 0.95]) {
        const near = Math.min(long, size * 0.8) * share * (0.8 + q() * 0.4);
        const far = Math.min(next.long, size * 0.8) * share * (0.8 + q() * 0.4);
        const mid = a + (((next.a - a + TAU) % TAU) * (0.3 + q() * 0.4));
        const G = g.createRadialGradient(0, 0, 0, 0, 0, Math.max(near, far));
        G.addColorStop(0, ink(FACE, 0.3));
        G.addColorStop(1, ink(FACE, 0.03 + q() * 0.13));
        g.fillStyle = G;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(...polar(a, near));
        g.lineTo(...polar(mid, (near + far) * (0.4 + q() * 0.12)));
        g.lineTo(...polar(next.a, far));
        g.fill();
        // Part of a ring, where the loose ice ends.
        if (share !== 0.62 || i % 3 === 1) continue;
        g.strokeStyle = ink(RIM, 0.22 + q() * 0.16);
        g.lineWidth = 0.45;
        g.beginPath();
        g.moveTo(...polar(a, near));
        g.lineTo(...polar(mid, (near + far) * 0.47));
        if (i % 2) g.lineTo(...polar(next.a, far));
        g.stroke();
      }
    }
    for (const { a, long } of arms) {
      hairline(g, q, polar(a, size * 0.06), a, long, light ? 0.8 : 0.75, 0.8);
      if (long > size * 0.75) hairline(g, q, polar(a, long * 0.4), a + (q() < 0.5 ? 0.6 : -0.6), long * 0.26, 0.5, 0.5);
    }
    // Crushed ice: a heap of splinters, white where they lie thick.
    for (let i = 0; i < 34; i++) {
      const [sx, sy] = polar(q() * TAU, size * 0.2 * q() ** 0.7);
      const r = size * (0.03 + q() * 0.065);
      const turn = q() * TAU;
      g.fillStyle = light ? ink(i % 3 ? [255, 255, 255] : [140, 178, 220], i % 3 ? 0.9 : 0.75) : ink([238, 246, 255], 0.25 + q() * 0.6);
      g.beginPath();
      for (const [k, w] of [[0, 1.5], [2.1, 0.8], [3.4, 1], [4.7, 0.7]]) g.lineTo(sx + Math.cos(turn + k) * r * w, sy + Math.sin(turn + k) * r * w);
      g.fill();
    }
    // Powder, thrown to the side the pick went.
    for (let i = 0; i < 60; i++) {
      const [px, py] = polar(lean + (q() - 0.5) * (i < 44 ? 1.3 : TAU), size * (0.12 + q() ** 1.6 * (i < 44 ? 1.05 : 0.45)));
      const near = 1 - Math.hypot(px, py) / (size * 1.25);
      g.fillStyle = ink(light ? [120, 164, 212] : [236, 244, 254], near * (0.25 + q() * 0.55));
      g.beginPath();
      g.arc(px, py, 0.18 + q() ** 2 * 0.5, 0, TAU);
      g.fill();
    }
    g.fillStyle = ink(light ? [78, 118, 166] : [30, 48, 74], 0.8);
    g.beginPath();
    g.ellipse(0, 0, size * 0.045, size * 0.036, 0.4, 0, TAU);
    g.fill();
    g.restore();
  };

  /** A place for a pick mark: near an edge, with nothing round it. */
  const placeForPick = ({ box, isBare }: Holder, q: Rand, size: number): Point | null => {
    for (let i = 0; i < 40; i++) {
      const x = q() < 0.7 ? box.w - size * (0.8 + q() * 1.6) : size * (0.8 + q() * 1.6);
      const y = q() < 0.5 ? size * (0.7 + q() * 0.8) : box.h - size * (0.7 + q() * 0.8);
      if (x > 0 && y > 0 && isBare({ x: x - size, y: y - size, w: size * 2, h: size * 2 })) return [x, y];
    }
    return null;
  };

  /** A card of ice. Its rim holds a little colour, and it has cracked where it is empty; now and then somebody tried it with a pick. */
  const pane = (g: Pen, holder: Holder) => {
    const { box, index } = holder;
    g.save();
    g.beginPath();
    g.roundRect(0, 0, box.w, box.h, box.r);
    g.clip();
    for (const [width, alpha] of [[18, 0.016], [14, 0.02], [10, 0.024], [6.5, 0.028], [3.5, 0.032]]) {
      g.strokeStyle = ink(ice, alpha);
      g.lineWidth = width;
      g.beginPath();
      g.roundRect(0, 0, box.w, box.h, box.r);
      g.stroke();
    }
    const q = seeded(index * 29 + 3);
    const size = Math.min(24, box.h * 0.2);
    const spot = index % 3 === 1 && box.h > 60 ? placeForPick(holder, q, size) : null;
    if (spot) pickMark(g, spot[0], spot[1], size, index);
    if (box.h > 56) {
      const isBare: Holder["isBare"] = (area) =>
        holder.isBare(area) && !(spot && Math.hypot(area.x + area.w / 2 - spot[0], area.y + area.h / 2 - spot[1]) < size * 1.6);
      cracks(g, { box, index, isBare }, index + 2);
    }
    g.restore();
  };

  return { pane, pickMark, sheet, hairline, bubbles, cracks };
}
