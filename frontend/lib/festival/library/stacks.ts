import { seeded, type Look, type Pen, type Rand, type Rgb } from "../look";
import { libraryInks as ink, type Depth, type LibraryThings } from "./things";

/** How closely a stretch of shelving is drawn: a soft tone, stripes, books without outlines, or every book. */
export type Closeness = "tone" | "stripes" | "books" | "bindings";
/** A stretch of shelving: `s` is its size (a person beside it is 26 tall at 1) and `calm` the share of its bays that have doors or drawers. */
export type Reach = Depth & { s: number; close: Closeness; calm?: number };
/** One shelf of one bay, from x1 to x2, whose board is at y with `h` over it. */
export type Shelf = { bay: number; shelf: number; x1: number; x2: number; y: number; h: number };
/** Whether a shelf is left without books. */
type Kept = (shelf: Shelf) => boolean;
/** Where one stands: everything goes back to vx, vy, and gallery 0 lies `drop` under the eye. On the ground there is no rail along it. */
export type View = { vx: number; vy: number; drop: number; lowest: number; grounded?: boolean };

/** From one gallery to the next. */
const STOREY = 58;
/** How far from the eye's height a stack is drawn at most: further up and down nothing of it is seen. */
const [ABOVE, BELOW] = [140, 109];
/** Shelves in a bay where some are kept. */
const KEPT_SHELVES = 6;
/** Bays keep to one family of bindings, so a wall of books has large quiet areas and no confetti. */
const FAMILIES: readonly (readonly Rgb[])[] = [
  [ink.leather, ink.buckram, ink.oxblood], [ink.moss, ink.buckram, ink.slate], [ink.navy, ink.slate, ink.buckram], [ink.ochre, ink.leather, ink.buckram],
  [ink.plum, ink.leather, ink.slate], [ink.oxblood, ink.leather, ink.ochre], [ink.slate, ink.moss, ink.navy], [ink.buckram, ink.ochre, ink.moss],
];
const mixed = (a: Rgb, b: Rgb, share: number): Rgb => a.map((v, i) => v + (b[i] - v) * share);

export const floorOf = ({ vy, drop }: View, s: number, n: number) => vy + (drop - STOREY * n) * s;

/** The stacks of the library: shelving as tall as cliffs, with a gallery to every storey. */
export function libraryStacks({ light }: Look, things: LibraryThings) {
  const { pens, shade, area, enamel, steel } = things;
  const { draw, disc, at } = pens;

  const stroke = (g: Pen, x1: number, y1: number, x2: number, y2: number, colour: string, width: number) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.stroke();
  };
  const frame = (g: Pen, x: number, y: number, w: number, h: number, colour: string, width: number) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.strokeRect(x, y, w, h);
  };

  /** Books from x1 to x2 on a board at y, in a space `h` high. */
  const books = (g: Pen, reach: Reach, q: Rand, x1: number, x2: number, y: number, h: number, family: readonly Rgb[], full: number) => {
    const { s } = reach;
    const outlined = reach.close === "bindings";
    const block = (colour: Rgb, share: number, x: number, w: number, high: number, foot = y) => {
      g.fillStyle = shade(reach, colour, share, x, foot);
      g.fillRect(x, foot - high, w, high);
    };
    const edge = (colour: Rgb, x: number) => shade(reach, mixed(colour, ink.line, light ? 0.5 : 0.8), light ? 0.95 : 0.9, x, y);
    const pick = () => family[Math.floor(q() * family.length)];
    const thinnest = 1.2 * s;
    let x = x1 + q() * 1.4 * s;
    while (x < x2 - thinnest) {
      const room = x2 - x;
      const colour = family[Math.floor(q() ** 1.5 * family.length)];
      const [what, u, v] = [q(), q(), q()];
      const strong = 0.82 + v * 0.3;
      if (what > full) x += (2 + u * 7) * s;
      else if (what < 0.56) {
        // A set: the same height and cloth all along.
        const wide = (1.3 + u * 1.3) * s;
        const n = Math.min(Math.floor(room / wide), 3 + Math.floor(v * 7));
        if (n < 1) break;
        const high = h * (0.7 + q() * 0.27);
        block(colour, strong, x, n * wide, high);
        if (outlined) {
          const band = q();
          if (band < 0.42) block(mixed(colour, band < 0.2 ? ink.paper : ink.brass, 0.6), strong, x, n * wide, 0.8 * s, y - high * (0.62 + band * 0.5));
          for (let i = 0; i <= n; i++) stroke(g, x + i * wide, y - high, x + i * wide, y, edge(colour, x), 0.22);
          stroke(g, x, y - high, x + n * wide, y - high, edge(colour, x), 0.25);
        }
        x += n * wide + (q() < 0.3 ? 0.8 * s : 0);
      } else if (what < 0.76) {
        for (let i = 0; i < 3 && x < x2 - 2 * s; i++) {
          const [wide, high, own] = [Math.min(x2 - x, (1.2 + q() * 2) * s), h * (0.58 + q() * 0.4), pick()];
          block(own, 0.8 + q() * 0.3, x, wide, high);
          if (outlined) {
            frame(g, x, y - high, wide, high, edge(own, x), 0.25);
            if (wide > 2.4 * s) block(mixed(own, ink.paper, 0.7), 0.86, x + 0.3 * s, wide - 0.6 * s, 1.1 * s, y - high * 0.8 + 1.1 * s);
          }
          x += wide;
        }
      } else if (what < 0.82 && room > 6 * s) {
        // One has gone over against its neighbours, and the gap it left is on its right.
        const [wide, high] = [1.7 * s, h * 0.78];
        at(g, x, y, 1, () => {
          g.fillStyle = shade(reach, colour, strong, x, y);
          g.fillRect(0, -high, wide, high);
          if (outlined) frame(g, 0, -high, wide, high, edge(colour, x), 0.28);
        }, -0.26 - u * 0.16);
        x += wide + h * 0.1 + 1.2 * s;
      } else if (what < 0.87 && room > 8 * s) {
        let up = 0;
        for (let i = 0; i < 2 + Math.floor(u * 3) && up < h * 0.7; i++) {
          const [thick, wide, own] = [(1 + q() * 0.8) * s, (5.4 + q() * 1.8) * s, pick()];
          block(own, 0.9, x + (7.2 * s - wide) * q(), wide, thick, y - up);
          up += thick;
          if (outlined) stroke(g, x + 0.6 * s, y - up, x + 6.6 * s, y - up, edge(own, x), 0.25);
        }
        x += 8 * s;
      } else if (what < 0.915 && room > 6 * s) {
        // Archive boxes, each with its slip.
        const [wide, high] = [(4.6 + u * 1.6) * s, h * 0.82];
        for (let i = 0; i < Math.min(3, Math.floor(room / wide)); i++, x += wide) {
          block(v < 0.5 ? ink.stone : ink.buckram, 0.92, x, wide - 0.3 * s, high);
          if (!outlined) continue;
          frame(g, x, y - high, wide - 0.3 * s, high, edge(ink.stone, x), 0.28);
          block(ink.paper, 1, x + wide * 0.24, wide * 0.46, high * 0.26, y - high * 0.54);
          disc(g, x + wide * 0.46, y - high * 0.26, 0.55 * s, edge(ink.stone, x), 0);
        }
      } else if (outlined && room > 7 * s) {
        // Plans, rolled up.
        for (const [dx, up] of [[1.2, 1.2], [3.6, 1.2], [6, 1.2], [2.4, 3.2], [4.8, 3.2]]) {
          disc(g, x + dx * s, y - up * s, 1.15 * s, shade(reach, ink.paper, 0.9, x, y), 0.28);
          disc(g, x + dx * s, y - up * s, 0.4 * s, shade(reach, ink.deep, 0.7, x, y), 0);
        }
        x += 7.8 * s;
      } else x += 2 * s;
    }
  };

  /** Not everything here is a book: a plan chest, or a cupboard. */
  const closedBay = (g: Pen, reach: Reach, isChest: boolean, x1: number, x2: number, top: number, foot: number) => {
    const { s, close } = reach;
    const [near, middle] = [close === "bindings", (x1 + x2) / 2];
    const rows = isChest ? Math.round((foot - top) / (6.4 * s)) : 2;
    const high = (foot - top) / rows;
    for (let j = 0; j < rows; j++) for (const [a, b] of isChest ? [[x1, x2]] : [[x1, middle - 0.3 * s], [middle + 0.3 * s, x2]]) {
      const [y, h] = [top + high * j + 0.5 * s, high - s];
      area(g, reach, ink.wood, 0.76, a, y, b - a, h);
      const thin = shade(reach, ink.line, 0.7, (a + b) / 2, y);
      frame(g, a, y, b - a, h, thin, near ? 0.3 : 0.2);
      if (!near) continue;
      g.fillStyle = shade(reach, ink.brass, 1.1, (a + b) / 2, y);
      if (isChest) for (const u of [0.24, 0.76]) g.fillRect(a + (b - a) * u - 1.5 * s, y + h / 2 - 0.4 * s, 3 * s, 0.9 * s);
      else {
        g.fillRect(a < middle - s ? b - 1.8 * s : a + 0.6 * s, y + h / 2 - 1.4 * s, 1.1 * s, 2.8 * s);
        frame(g, a + 2.4 * s, y + 2.6 * s, b - a - 4.8 * s, h - 5.2 * s, thin, 0.3);
      }
    }
  };

  /** Shelving from x1 to x2 between two heights, its first bay at the corner that `from` names (1 is the left one). */
  const shelves = (g: Pen, reach: Reach, seed: number, x1: number, x2: number, top: number, foot: number, from: 1 | -1 = 1, kept?: Kept) => {
    const { s, close, calm = 0.17 } = reach;
    const q = seeded(seed);
    const [wide, high] = [35 * s, foot - top];
    const near = close === "bindings";
    area(g, reach, ink.deep, light ? 0.62 : 0.4, x1, top, x2 - x1, high);
    for (let i = 0; i < Math.ceil((x2 - x1) / wide); i++) {
      const start = from > 0 ? x1 + i * wide : x2 - (i + 1) * wide;
      const [left, right] = [Math.max(x1, start), Math.min(x2, start + wide)];
      const board = (y: number) => {
        area(g, reach, ink.wood, 0.86, left, y - 1.1 * s, right - left, 1.1 * s);
        if (near) stroke(g, left, y, right, y, shade(reach, ink.line, 0.8, left, y), 0.3);
      };
      const family = FAMILIES[Math.floor(q() * FAMILIES.length)];
      const isClosed = close !== "stripes" && !kept && q() < calm && right - left > 12 * s;
      if (close === "tone") {
        // Too far to tell books: a bay is one soft colour, with a hint of its boards.
        area(g, reach, mixed(family[0], ink.wood, 0.8), 0.68 + q() * 0.12, left, top, right - left, high);
        for (let k = 1; k < 5; k++) area(g, reach, ink.wood, 0.94, left, top + (high * k) / 5, right - left, 1.4 * s);
      } else if (isClosed) closedBay(g, reach, q() < 0.5, left + 2.6 * s, right - 0.6 * s, top, foot);
      else {
        const heights = Array.from({ length: kept ? KEPT_SHELVES : Math.round(high / ((7.6 + q() * 2.4) * s)) }, () => 0.8 + q() * 0.45);
        const all = heights.reduce((sum, part) => sum + part, 0);
        let y = top;
        heights.forEach((part, shelf) => {
          const h = (high * part) / all;
          y += h;
          board(y);
          if (kept?.({ bay: i, shelf, x1: left + 2 * s, x2: right - 0.6 * s, y: y - 1.1 * s, h: h - 1.4 * s })) return;
          // Where some shelves are empty, the others look the same whichever those are.
          const own = kept ? seeded(seed * 31 + i * 7 + shelf) : q;
          if (close !== "stripes") return books(g, reach, own, left + 1.3 * s, right - 1.3 * s, y - 1.1 * s, h - 2 * s, family, own() < 0.12 && !kept ? 0.6 : 0.95);
          for (let x = left + 2 * s; x < right; ) {
            const run = Math.min(right - x, (9 + own() * 20) * s);
            if (own() < 0.86) area(g, reach, mixed(family[Math.floor(own() * 3)], ink.wood, 0.3), 0.7 + own() * 0.2, x, y - h * 0.86, run, h * 0.72);
            x += run;
          }
        });
      }
      area(g, reach, ink.wood, 1, from > 0 ? left : right - 2 * s, top, 2 * s, high);
      if (near) for (const x of from > 0 ? [left, left + 2 * s] : [right, right - 2 * s]) stroke(g, x, top, x, foot, shade(reach, ink.line, 0.8, x, (top + foot) / 2), 0.35);
    }
  };

  /** A stack as tall as a cliff, from its near corner at `x` to `out`. Its front faces us, and its end the open middle. `keep` says which storeys have shelves without books. */
  const cliff = (g: Pen, view: View, reach: Reach, seed: number, x: number, out: number, keep?: (storey: number) => Kept | undefined) => {
    const { s, close } = reach;
    const { vx, vy } = view;
    const near = close === "bindings";
    const way = x > vx ? 1 : -1;
    const [x1, x2] = way > 0 ? [x, out] : [out, x];
    const storeys: number[] = [];
    for (let n = view.lowest; floorOf(view, s, n) > vy - ABOVE; n++) if (floorOf(view, s, n + 1) < vy + BELOW) storeys.push(n);
    // The far edge of the end panel.
    const [back, edge] = [0.925, vx + (x - vx) * 0.925];
    for (const n of storeys) {
      const [y, top] = [floorOf(view, s, n), floorOf(view, s, n + 1)];
      shelves(g, reach, seed + n * 17 + 60, x1, x2, top + 3.4 * s, y, way, keep?.(n));
      const trace = (u1: number, u2: number, v1: number, v2: number) => {
        const point = (u: number, v: number) => g.lineTo(x + (edge - x) * u, v + (vy - v) * (1 - back) * u);
        g.beginPath();
        point(u1, v1);
        point(u2, v1);
        point(u2, v2);
        point(u1, v2);
        g.closePath();
      };
      const wood = (share: number) => {
        const G = g.createLinearGradient(0, top, 0, y);
        for (const u of [0, 0.5, 1]) G.addColorStop(u, shade(reach, ink.wood, share, x, top + (y - top) * u));
        return G;
      };
      const thin = shade(reach, ink.line, 0.8, x, (y + top) / 2);
      trace(0, 1, top, y + 0.3);
      g.fillStyle = wood(0.8);
      g.fill();
      for (const [a, b] of [[0.12, 0.5], [0.56, 0.94]]) {
        trace(0.2, 0.8, top + (y - top) * a, top + (y - top) * b);
        g.fillStyle = wood(0.94);
        g.fill();
        g.strokeStyle = thin;
        g.lineWidth = 0.3;
        if (near) g.stroke();
      }
      const backAt = (v: number) => v + (vy - v) * (1 - back);
      stroke(g, x, top, x, y, thin, near ? 0.5 : 0.3);
      stroke(g, edge, backAt(top), edge, backAt(y), thin, near ? 0.5 : 0.3);
      trace(0, 1, y, y + 3.4 * s);
      g.fillStyle = shade(reach, ink.iron, 0.9, x, y);
      g.fill();
    }
    // The galleries stand out in front of the books.
    for (const n of storeys) {
      const y = floorOf(view, s, n);
      area(g, reach, ink.iron, 1, x1, y, x2 - x1, 3.4 * s);
      if (near) {
        for (const v of [y, y + 3.4 * s]) stroke(g, x1, v, x2, v, shade(reach, ink.line, 1, x, y), 0.4);
        for (let u = x + way * 4; u > x1 && u < x2; u += way * 9 * s) stroke(g, u, y + s, u, y + 2.6 * s, shade(reach, ink.line, 0.7, u, y), 0.35);
      }
      if (!view.grounded || n > 0) rail(g, reach, x, out, y);
    }
  };
  /** The rail along a gallery at y, from one end to the other. */
  const rail = (g: Pen, reach: Reach, from: number, to: number, y: number) => {
    const { s, close } = reach;
    const [x1, x2] = [Math.min(from, to), Math.max(from, to)];
    const step = (from < to ? 1 : -1) * 17.5 * s;
    for (let u = from; u >= x1 && u <= x2; u += step) area(g, reach, ink.iron, 1.1, u - 0.45 * s, y - 14 * s, 0.9 * s, 14 * s);
    for (const [up, w] of close === "bindings" ? [[14, 1.1], [9.4, 0.5], [4.8, 0.5]] : [[14, 1]]) area(g, reach, ink.iron, 1.1, x1, y - up * s, x2 - x1, w * s);
  };
  /** A sign that stands out from the corner of a stack at x, y, towards the middle. */
  const blade = (g: Pen, words: string, x: number, y: number, s: number, k: number) =>
    at(g, x, y, s, () => {
      draw(g, "M0 0L-25 0M-4 0L-4 2M-22 0L-22 2", 0.8, steel);
      enamel(g, words, -13, 6.6, 23, 9.4, 6.2, k);
    });

  return { shelves, cliff, rail, blade, stroke };
}
export type LibraryStacks = ReturnType<typeof libraryStacks>;
