import { ownOf } from "../../themeOptions";
import { kit } from "../kit";
import { TAU, glow, seeded, type Look, type Pen, type Rand, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";

export function overgrownInks({ light }: Look) {
  return {
    line: light ? [44, 60, 62] : [108, 136, 146],
    leaf: [112, 158, 96], deep: [62, 112, 86], fresh: [166, 196, 104], moss: [138, 156, 92], straw: [206, 188, 126], bark: [126, 112, 88],
    stone: [150, 154, 148], plaster: light ? [186, 172, 150] : [140, 152, 160], brick: [190, 122, 98], wood: [160, 120, 84], soil: [112, 84, 66], steel: [120, 134, 142],
    water: [122, 172, 182], sky: [150, 196, 206], haze: [234, 226, 198], far: [124, 156, 160],
    coral: [214, 104, 76], cream: [246, 234, 208], sun: [236, 184, 74], sage: [142, 176, 160], blue: [108, 146, 178], red: [204, 82, 66], plum: [160, 116, 160], fur: [206, 128, 78],
    lamp: [255, 206, 128], moon: [232, 238, 246],
  } satisfies Record<string, Rgb>;
}

const KINDS = ["daisy", "poppy", "bell", "buttercup"] as const;
type Kind = (typeof KINDS)[number];
type Tints = readonly [string, string, string, string];

/** The pens of a city that plants have taken back, and the plants themselves: each has its own stems and leaves. */
export function overgrownPlants(look: Look) {
  const { light, tone, isLit } = look;
  const ink = overgrownInks(look);
  const own = ownOf("overgrown", look);
  const pens = kit(look, ink.line);
  const { line, form, draw, disc, plate, at } = pens;

  /** A colour of this place, `k` strong. By night everything leans to the blue of the moonlight. */
  const c = (colour: Rgb, k = 0.8, night = k * 0.7) => (light ? tone(k, colour) : tone(night, colour.map((v, i) => v * 0.6 + [84, 126, 166][i] * 0.4)));
  /** For the smallest things close by: at night they keep their own colour, or nobody could tell what they are. */
  const close = (colour: Rgb, k: number) => tone(light ? k : k * 0.84, colour);
  const white = light ? "#fffdf6" : tone(0.62, [214, 222, 226]);
  const dark = light ? tone(0.82, ink.line) : tone(0.16, ink.sky);
  /** Lamplight falls on what is there: it lifts the colours and leaves the dark ones dark. */
  const lit = (g: Pen, x: number, y: number, r: number, k: number, flat = 1, place = 0) => {
    if (!isLit(place)) return;
    g.save();
    if (light) {
      // On a pale ground there is nothing dark to lift: the lamp only lays its colour over it.
      g.translate(x, y);
      g.scale(1, flat);
      glow(g, 0, 0, r, EVENING_LAMP, k * 0.8);
      return g.restore();
    }
    g.globalCompositeOperation = "color-dodge";
    g.translate(x, y);
    g.scale(1, flat);
    glow(g, 0, 0, r, [178, 128, 62], k);
    g.restore();
  };

  /** A line through points. What grows at random is drawn with it: as a path string each would be kept for good. */
  const stem = (g: Pen, colour: string, width: number, ...points: number[]) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    for (let i = 0; i < points.length; i += 2) g.lineTo(points[i], points[i + 1]);
    g.stroke();
  };
  const greens = (k: number, mossy = false): Tints => [c(ink.deep, k), c(ink.leaf, k), c(mossy ? ink.moss : ink.leaf, k * 0.9), c(ink.fresh, k)];
  /** One leaf, from its stalk to its tip. */
  const leaf = (g: Pen, x: number, y: number, l: number, w: number, turn: number, colour: string, edge = 0) => {
    const [dx, dy] = [Math.cos(turn) * l, Math.sin(turn) * l];
    const [px, py] = [-Math.sin(turn) * w, Math.cos(turn) * w];
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + dx * 0.42 + px, y + dy * 0.42 + py, x + dx, y + dy);
    g.quadraticCurveTo(x + dx * 0.42 - px, y + dy * 0.42 - py, x, y);
    g.fillStyle = colour;
    g.fill();
    if (!edge) return;
    g.strokeStyle = line;
    g.lineWidth = edge;
    g.stroke();
    if (l > 5) stem(g, line, edge, x, y, x + dx * 0.8, y + dy * 0.8);
  };
  /** A blade of grass: broad at the ground, gone at the tip. */
  const blade = (g: Pen, x: number, y: number, h: number, lean: number, w: number, colour: string) => {
    g.beginPath();
    g.moveTo(x - w / 2, y);
    g.quadraticCurveTo(x - w / 2 + lean * 0.2, y - h * 0.6, x + lean, y - h);
    g.quadraticCurveTo(x + w / 2 + lean * 0.3, y - h * 0.55, x + w / 2, y);
    g.fillStyle = colour;
    g.fill();
  };
  const tuft = (g: Pen, x: number, y: number, h: number, n: number, q: Rand, k = 0.8, wide = h * 0.5) => {
    const tints = [...greens(k), c(ink.straw, k)];
    for (let i = 0; i < n; i++) {
      const u = (q() - 0.5) * 2;
      blade(g, x + u * wide * 0.4, y + q() * 0.6, h * (0.5 + q() * 0.5), u * wide + (q() - 0.5) * 2, Math.max(0.7, h * 0.1), tints[Math.floor(q() * 5)]);
    }
  };
  const tintOf = { daisy: white, poppy: c(ink.coral, 0.85), bell: c(ink.plum, 0.85), buttercup: c(ink.sun, 0.85) } satisfies Record<Kind, string>;
  const blossom = (g: Pen, x: number, y: number, h: number, kind: Kind, q: Rand, k: number) => {
    const lean = (q() - 0.5) * h * 0.3;
    stem(g, c(ink.deep, k), 0.6, x, y, x + lean * 0.3, y - h * 0.5, x + lean, y - h);
    leaf(g, x, y - h * 0.2, h * 0.3, h * 0.07, -0.5, c(ink.leaf, k));
    leaf(g, x, y - h * 0.34, h * 0.26, h * 0.06, -2.7, c(ink.leaf, k));
    const [fx, fy] = [x + lean, y - h];
    if (kind === "bell") {
      for (let i = 0; i < 6; i++) leaf(g, x + lean * (1 - i * 0.09), fy + i * h * 0.075, 1.6 + i * 0.3, 0.9, i % 2 ? 0.7 : 2.5, tintOf.bell);
      return;
    }
    const r = h * 0.11 + 0.7;
    for (let i = 0; i < 6; i++) leaf(g, fx, fy, r, r * 0.42, (i / 6) * TAU + q(), tintOf[kind], kind === "daisy" && light ? 0.15 : 0);
    disc(g, fx, fy, r * 0.34, kind === "poppy" ? dark : c(ink.sun, 0.9), 0);
  };
  /** A flower with a stem and two leaves of its own. In a good year it brings two smaller ones, in a poor one it often stays away. */
  const flower = (g: Pen, x: number, y: number, h: number, kind: Kind, q: Rand, k = 0.85) => {
    if (own.flowers === "few" && q() < 0.6) return;
    if (own.flowers === "many") {
      const more = seeded(Math.round(Math.abs(x * 3 + h * 11)) + 1);
      for (const way of [-1, 1]) blossom(g, x + way * (2.6 + more() * 2.4), y, h * (0.55 + more() * 0.3), KINDS[Math.floor(more() * KINDS.length)], more, k);
    }
    blossom(g, x, y, h, kind, q, k);
  };
  /** One frond of a fern: a bent rib with its small leaves in pairs. */
  const frond = (g: Pen, x: number, y: number, l: number, turn: number, k: number, bend = 1) => {
    const n = Math.max(5, Math.round(l / 1.5));
    const tints = [c(ink.leaf, k), c(ink.fresh, k * 0.9)];
    let [px, py, a] = [x, y, turn];
    for (let i = 0; i < n; i++) {
      const [nx, ny] = [px + (Math.cos(a) * l) / n, py + (Math.sin(a) * l) / n];
      stem(g, c(ink.deep, k), 0.45, px, py, nx, ny);
      const size = l * 0.2 * Math.sin(((i + 1.4) / (n + 1.4)) * Math.PI) + 0.5;
      if (i) for (const side of [-1, 1]) leaf(g, nx, ny, size, size * 0.26, a + side * 1.05, tints[side * bend > 0 ? 1 : 0]);
      a += (bend * 1.3) / n;
      [px, py] = [nx, ny];
    }
  };
  const fern = (g: Pen, x: number, y: number, l: number, k = 0.8) => {
    for (const [a, s, bend] of [[-2.7, 0.8, -1], [-0.4, 0.8, 1], [-2.2, 1, -1], [-0.95, 1, 1], [-1.75, 0.94, -1], [-1.35, 0.9, 1]]) frond(g, x, y, l * s, a, k, bend);
  };
  /** Cow parsley: thin stems that open like an umbrella. */
  const umbel = (g: Pen, x: number, y: number, h: number, q: Rand, k = 0.8) => {
    const stalk = c(ink.leaf, k);
    const lean = (q() - 0.5) * h * 0.2;
    const head = (hx: number, hy: number, r: number) => {
      for (let i = -3; i <= 3; i++) {
        const [tx, ty] = [hx + (i / 3) * r, hy - r * (0.62 - (i / 3) ** 2 * 0.26)];
        stem(g, stalk, 0.35, hx, hy, tx, ty);
        for (const [dx, dy] of [[-0.6, 0], [0.6, 0.1], [0, -0.6]]) disc(g, tx + dx, ty + dy, 0.55, white, 0);
      }
    };
    stem(g, stalk, 0.6, x, y, x + lean * 0.3, y - h * 0.5, x + lean, y - h * 0.8);
    stem(g, stalk, 0.6, x, y - h * 0.4, x + h * 0.14, y - h * 0.46, x + h * 0.2, y - h * 0.6);
    head(x + lean, y - h * 0.8, h * 0.28);
    head(x + h * 0.2, y - h * 0.6, h * 0.17);
    for (const [v, a] of [[0.12, -0.3], [0.2, -2.8], [0.3, -0.6]]) frond(g, x, y - h * v, h * 0.34, a, k, a < -1.5 ? -1 : 1);
  };
  /**
   * Ivy that climbs what is between `x` and `x + w`: stems that wander upwards, with leaves on both sides. `rise` says how much of `h` it reaches at
   * each part of that width.
   */
  const ivy = (g: Pen, x: number, y: number, w: number, h: number, stems: number, size: number, seed: number, { k = 0.8, edge = 0, rise = () => 1, tints = greens(k) }: { k?: number; edge?: number; rise?: (u: number) => number; tints?: Tints } = {}) => {
    const q = seeded(seed);
    const leaves: [x: number, y: number, turn: number, tint: string][] = [];
    for (let i = 0; i < stems; i++) {
      const u = (i + q()) / stems;
      const top = h * rise(u) * (0.55 + q() * 0.45);
      let [px, py, turn] = [x + u * w, y, 0];
      const way = [px, py];
      while (y - py < top) {
        turn = turn * 0.7 + (q() - 0.5) * 0.9;
        px += Math.sin(turn) * size * 0.8;
        py -= Math.cos(turn) * size * 0.8;
        // It holds on to what it climbs, so it never leaves it.
        if (px < x || px > x + w) (px = Math.min(x + w, Math.max(x, px)), (turn = -turn * 0.6));
        way.push(px, py);
        for (const side of [-1, 1]) if (q() > ((y - py) / top) * 0.4) {
          const out = side * (0.2 + q() * 1.1) * size;
          leaves.push([px + out, py + (q() - 0.4) * size, Math.PI / 2 + (q() - 0.5) * 1.5 - side * 0.5, tints[Math.min(3, Math.floor(q() * 4))]]);
        }
      }
      stem(g, c(ink.bark, k * 0.9), size * 0.12 + 0.15, ...way);
    }
    for (const [lx, ly, turn, tint] of leaves) leaf(g, lx, ly - size * 0.4, size * (0.9 + ((Math.abs(lx) * 7) % 1) * 0.3), size * 0.52, turn, tint, edge);
  };
  /** A shoot that hangs over an edge. */
  const trail = (g: Pen, x: number, y: number, l: number, size: number, q: Rand, k = 0.8, edge = 0) => {
    const tints = greens(k);
    let px = x;
    for (let v = 0; v < l; v += size * 0.9) {
      const nx = px + (q() - 0.5) * size * 0.5;
      stem(g, c(ink.deep, k), 0.35, px, y + v, nx, y + v + size * 0.9);
      const s = size * (1 - (v / l) * 0.45);
      for (const side of [-1, 1]) leaf(g, nx, y + v, s, s * 0.42, Math.PI / 2 - side * (0.7 + q() * 0.4), tints[Math.floor(q() * 4)], edge);
      px = nx;
    }
  };
  /** A tree grown from its own seed: trunk, branches, twigs, and leaves only where there are twigs. */
  const tree = (g: Pen, x: number, y: number, h: number, seed: number, { k = 0.7, size = 3, many = 9, levels = 4, spread = 0.52, tints = greens(k, seed % 2 > 0) }: { k?: number; size?: number; many?: number; levels?: number; spread?: number; tints?: Tints } = {}) => {
    const q = seeded(seed);
    const limbs: [width: number, ...points: number[]][] = [];
    const leaves: [x: number, y: number, a: number, b: number][] = [];
    const grow = (bx: number, by: number, turn: number, len: number, wide: number, left: number) => {
      const [ex, ey] = [bx + Math.cos(turn) * len, by + Math.sin(turn) * len];
      const bend = (q() - 0.5) * len * 0.14;
      limbs.push([wide, bx, by, bx + (ex - bx) * 0.5 + bend, by + (ey - by) * 0.5, ex, ey]);
      const twigs = left <= 1 ? many : left === levels ? 0 : many * 0.9;
      for (let i = 0; i < twigs; i++) {
        const v = 0.15 + q() * 1.05;
        const r = (q() + q() - 1) * len * 0.8;
        leaves.push([bx + (ex - bx) * v - Math.sin(turn) * r, by + (ey - by) * v + Math.cos(turn) * r, q(), q()]);
      }
      if (!left) return;
      // The main shoot goes on, and side branches leave it on both sides, the lowest the flattest.
      grow(ex, ey, turn + (q() - 0.5) * 0.4 + (-Math.PI / 2 - turn) * 0.15, len * (0.68 + q() * 0.12), wide * 0.7, left - 1);
      for (const [side, v] of [[-1, 0.62 + q() * 0.2], [1, 0.86 + q() * 0.14], [q() < 0.5 ? -1 : 1, 1]]) {
        const u = left === levels ? Math.max(v, 0.8) : v;
        grow(bx + (ex - bx) * u, by + (ey - by) * u, turn + side * spread * (1.1 + q() * 0.8), len * (0.5 + q() * 0.18), wide * 0.55, left - 1);
      }
    };
    grow(x, y, -Math.PI / 2, h * 0.31, Math.max(0.6, h * 0.045), levels);
    const paint = (behind: boolean) => {
      for (const [lx, ly, a, b] of leaves) {
        if (b < 0.34 !== behind) continue;
        // Light comes from above: the leaves on top are the fresh ones.
        const v = Math.min(3, Math.max(0, Math.floor((1 - (ly - y + h) / h) * 2.6 + a * 2 - 0.3)));
        const under = behind ? size * 0.4 : 0;
        leaf(g, lx + under, ly + under, size * (0.8 + a * 0.5), size * 0.36, 0.4 + a * 2.4, behind ? tints[0] : tints[v]);
      }
    };
    paint(true);
    for (const [wide, ...points] of limbs) stem(g, c(ink.bark, k), wide, ...points);
    paint(false);
  };
  /** The first two leaves of anything. */
  const seedling = (g: Pen, x: number, y: number, h: number, k = 0.9) => {
    stem(g, c(ink.leaf, k), Math.max(0.5, h * 0.12), x, y, x, y - h * 0.6);
    for (const turn of [-2.5, -0.64]) leaf(g, x, y - h * 0.55, h * 0.72, h * 0.24, turn, c(ink.fresh, k), h > 5 ? 0.3 : 0.15);
  };
  /** A small round bird on its feet, looking right. */
  const bird = (g: Pen, x: number, y: number, s: number, turn = 0) =>
    own.animals &&
    at(g, x, y, s, () => {
      draw(g, "M-.8-1.6L-1 0M.9-1.6L1 0", 0.5);
      at(g, 0, -1.4, 1, () => {
        form(g, "M-3.4-2L-7.4-1L-7-.1L-3-.4Z", close([150, 128, 104], 0.95), 0.35);
        form(g, "M-4-1.6C-4-4.6-1.6-5-.4-6.4C.6-8.2 4-8 4.2-5.4C4.4-2 2.6 .4-.4 .4C-2.4 .4-3.8-.4-4-1.6Z", close([172, 148, 122], 0.9), 0.45);
        form(g, "M.6 .3C2.6 0 4.2-2.4 4-4.6C2.6-4.4 .8-2.4 .6 .3Z", light ? c(ink.coral, 0.7) : close(ink.coral, 1), 0);
        form(g, "M-3.4-2.4C-2-4-.2-3.6 .6-2.4C-.6-.8-2.4-.8-3.4-2.4Z", close([126, 106, 86], 0.95), 0.3);
        form(g, "M4-6L6-5.4L4-4.8Z", close(ink.sun, 0.95), 0.3);
        disc(g, 2.6, -6, 0.5, dark, 0);
      }, turn);
    });
  /** A bird a long way off, its wings `up` from -1 to 1. */
  const farBird = (g: Pen, x: number, y: number, s: number, up: number, k = 0.5) => {
    if (!own.animals) return;
    g.strokeStyle = c(ink.line, k, 0.5);
    g.lineWidth = 0.9 * Math.sqrt(s);
    g.beginPath();
    g.moveTo(x - 6 * s, y - (1 + up * 2.4) * s);
    g.quadraticCurveTo(x - 2.4 * s, y - (2.4 + up * 1.4) * s, x, y);
    g.quadraticCurveTo(x + 2.4 * s, y - (2.4 + up * 1.4) * s, x + 6.2 * s, y - (1.2 + up * 2.4) * s);
    g.stroke();
  };
  /** Fireflies, each with its own way and its own light. There are none by day. */
  const fireflies = (g: Pen, places: readonly (readonly [x: number, y: number, size: number])[], turn: number) => {
    for (const [i, [x, y, s]] of places.entries()) {
      // They come out one after the other as it gets dark. In a pale picture they would only be specks.
      if (light || !isLit(i * 3 + 1)) continue;
      const a = turn * TAU;
      const on = 0.55 + 0.45 * Math.sin(a * (5 + (i % 3)) + i * 2.4);
      const [fx, fy] = [x + Math.sin(a * (1 + (i % 2)) + i) * 7, y + Math.sin(a * (2 + (i % 2)) + i * 1.7) * 4];
      glow(g, fx, fy, 7 * s, [214, 240, 130], 0.55 * on);
      disc(g, fx, fy, 0.75 * s, `rgba(244,255,196,${0.3 + 0.7 * on})`, 0);
    }
  };
  /** Boards on posts are held by the same wood everywhere. */
  const board = (g: Pen, x: number, y: number, w: number, h: number, k = 0.7) => plate(g, x, y, w, h, 0.4, c(ink.wood, k), 0.45);

  return { look, ink, pens, c, close, white, dark, lit, stem, greens, leaf, blade, tuft, flower, fern, frond, umbel, ivy, trail, tree, seedling, bird, farBird, fireflies, board };
}
export type OvergrownPlants = ReturnType<typeof overgrownPlants>;
