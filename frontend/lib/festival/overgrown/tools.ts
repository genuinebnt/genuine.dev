import { TAU, glow, seeded, smooth, type Pen } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { passed, places, traveller } from "../strip";
import type { WorldTools } from "../worldTools";
import type { OvergrownCity } from "./city";
import { POUR, type OvergrownGarden } from "./garden";
import { overgrownPlaces } from "./places";
import type { OvergrownPlants } from "./plants";

/** Seconds in which the leaves round the assistant's star come out once. */
const ROUND = 2.4;

/** Overgrown city on the pages beyond Home and on the site's own tools. */
export function overgrownTools(plants: OvergrownPlants, garden: OvergrownGarden, city: OvergrownCity): WorldTools {
  const { look, ink, pens, c, white, stem, greens, leaf, tuft, flower, fern, seedling, bird } = plants;
  const { robot, beans, sunflower, pot, greenhouse, bench } = garden;
  const { trafficLight, fox, hedgehog, mushrooms } = city;
  const { light, tone, ground } = look;
  const { line, draw, disc, plate, at } = pens;
  const [deep, middling, , fresh] = greens(0.86);

  // ── ⌘K and what else opens over a page ──
  const perch = (g: Pen) => {
    const q = seeded(18);
    fox(g, -98, 0.4, 1.05);
    tuft(g, -122, 0.6, 9, 12, q);
    flower(g, -72, 0.4, 14, "daisy", q);
    flower(g, -66, 0.4, 10, "poppy", q);
    pot(g, 0, 0.4, 1.2, q, "bush");
    pot(g, 13, 0.4, 1, q, "aloe");
    robot(g, -38, 0, 1.12, { tip: POUR, falls: 10 });
  };
  /** A shoot that creeps along an edge, its leaves upright. */
  const creeper = (g: Pen, from: number, to: number, size: number, seed: number) => {
    const q = seeded(seed);
    const way = Math.sign(to - from);
    stem(g, c(ink.bark, 0.8), 0.9, from, 0, from + (to - from) * 0.3, -0.8, from + (to - from) * 0.7, 0, to, -1.4);
    for (let x = from; way * (to - x) > 0; x += way * size * 0.62) {
      const s = size * (1 - (Math.abs(x - from) / Math.abs(to - from)) * 0.5);
      leaf(g, x, -0.2, s, s * 0.44, -Math.PI / 2 + way * (0.4 + (q() - 0.3) * 1.3), [deep, middling, fresh][Math.floor(q() * 3)], 0.25);
    }
  };
  const panel: WorldTools["panel"] = (g, { r }) => {
    const q = seeded(26);
    creeper(g, r + 2, r + 76, 8, 5);
    // The other end is where the robot stands on ⌘K.
    hedgehog(g, r + 100, 0.4, 1);
    tuft(g, r + 120, 0.6, 7, 10, q);
    mushrooms(g, r + 129, 0.4, 1, q);
  };
  const key: WorldTools["key"] = (g, w, index) => {
    if (index % 2) return seedling(g, w - 8, 0.4, 6);
    // A ladybird.
    at(g, 8, 0.2, 1, () => {
      disc(g, 2.6, -1.2, 1.1, line, 0);
      draw(g, "M-2.8 0C-2.8-4 2.6-4 2.6 0Z", 0.5);
      disc(g, 0, -1.3, 2.6, c(ink.red, 0.95, 0.8), 0.4, 1.7);
      for (const [dx, dy] of [[-1.2, -1.5], [0.6, -2], [0.9, -0.7]]) disc(g, dx, dy, 0.45, line, 0);
    });
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const q = seeded(9);
    const half = WELCOME / 2;
    g.fillStyle = thinningOut(g, -half, WELCOME, light ? [186, 200, 158] : [44, 62, 58], 0.9);
    g.fillRect(-half, -2, WELCOME, 3);
    for (let i = 0; i < 26; i++) {
      const x = (q() - 0.5) * WELCOME * 0.8;
      if (Math.abs(x) > 32) tuft(g, x, -0.6, 3 + q() * 4, 6, q, 0.7);
    }
    greenhouse(g, -106, -1, 0.5);
    flower(g, -48, -1, 11, "daisy", q);
    flower(g, -42, -1, 8, "poppy", q);
    robot(g, 58, -1.4, 0.72);
    sunflower(g, 86, -1, 26, 0.6);
    pot(g, 98, -1, 0.9, q, "trailing");
  };
  /** The star is a flower: its leaves come out one after the other, and begin again. */
  const working = (g: Pen, t: number) => {
    const n = 9;
    const u = (t / ROUND) % 1;
    for (let i = 0; i < n; i++) {
      const out = smooth((u * 1.5 - (i / n) * 0.9) / 0.24) * (1 - smooth((u - 0.86) / 0.14));
      const a = (i / n) * TAU - Math.PI / 2;
      if (out > 0.02) leaf(g, Math.cos(a) * 5.4, Math.sin(a) * 5.4, 8.6 * out, 3 * out, a + 0.25, [middling, fresh, deep][i % 3], 0.35);
    }
    at(g, 0, 0, 1.1, () => assistantStar(g, look));
  };

  // ── The focus timer: a sunflower that loses a petal with every bit of its time ──
  const timer: WorldTools["timer"] = (g, R, share, small) => {
    const n = small ? 14 : 38;
    const long = small ? 3.8 : 11;
    const ring = (r: number, width: number, colour: string) => {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, r, 0, TAU);
      g.stroke();
    };
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU - Math.PI / 2;
      const gone = Math.min(1, Math.max(0, share * n - i));
      const [x, y] = [Math.cos(a) * R, Math.sin(a) * R];
      // The green under each petal stays.
      leaf(g, x, y, long * 0.44, long * 0.2, a, c(ink.leaf, 0.7), 0);
      if (gone >= 1) continue;
      g.globalAlpha = 1 - gone * 0.6;
      leaf(g, x, y, long, long * (small ? 0.46 : 0.5), a + gone * 0.7, c(ink.sun, i % 2 ? 0.95 : 0.76, i % 2 ? 0.96 : 0.78), small ? 0 : 0.35);
      g.globalAlpha = 1;
    }
    if (!small) ring(R + 0.4, 2.6, line);
    ring(R + 0.4, small ? 1.4 : 1.7, c(ink.wood, 0.8));
  };

  // ── Along the top of the page: what one has read is green ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = w * p;
    stem(g, c(ink.moss, 0.8), 1.8, 0, 0.8, Math.max(0, tip - 6), 0.8);
    places(7, w, 26, (x, q, i) => {
      const up = passed(x, tip - 22, 34);
      if (!up || x > w - 40) return;
      at(g, x, 0.4, up, () => {
        if (i % 9 === 4) return sunflower(g, 0, 0, 11, q() - 0.5);
        if (i % 4 === 1) return flower(g, 0, 0, 7 + q() * 3, (["daisy", "poppy", "bell", "buttercup"] as const)[Math.floor(q() * 4)], q);
        if (i % 7 === 5) return fern(g, 0, 0, 7);
        tuft(g, 0, 0, 4 + q() * 4, 7, q);
      });
    });
    // It goes home at the end of the page.
    at(g, w - 13, 0.4, smooth((p - 0.96) / 0.04), () => greenhouse(g, -10, 0, 0.2));
    const walked = traveller(w, p, 34);
    robot(g, walked - 8, 0.4, 0.27, { step: p < 0.995 ? (walked / 9) % 1 || 0.01 : 0 });
  };

  // ── What reading earns ──
  /** One stem for a series: it has grown as far as the reading, and each part that is read is in flower. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const last = rows.findLastIndex(({ read }) => read);
    const reached = last < 0 ? 0 : rows[last].y;
    const s = phone ? 0.72 : 1;
    // A cane shows the way to the rest.
    stem(g, c(ink.wood, 0.5), 1.1, x, -6, x, foot);
    if (reached) {
      const way = [x, -8];
      for (let y = 0; y < reached; y += 9) way.push(x + Math.sin(y * 0.09) * 1.5 * s, y);
      stem(g, line, 2.6 * s, ...way, x, reached);
      stem(g, middling, 1.8 * s, ...way, x, reached);
      for (let y = 2, side = 1; y < reached - 8; y += 15, side = -side) if (rows.every((row) => Math.abs(row.y - y) > 10)) leaf(g, x, y, (side > 0 ? 6 : 8) * s, 2.8 * s, side > 0 ? 0.6 : Math.PI - 0.5, y % 2 ? fresh : middling, 0.3);
    }
    const R = 7.6 * s;
    for (const [i, { y, read }] of rows.entries()) {
      disc(g, x, y, read ? R * 0.8 : R * 0.7, ground, 0);
      if (read) {
        const tint = [ink.sun, ink.coral, ink.plum][i % 3];
        for (let k = 0; k < 9; k++) leaf(g, x, y, R, R * 0.3, (k / 9) * TAU, c(tint, k % 2 ? 0.92 : 0.74, k % 2 ? 0.74 : 0.6), 0.25);
        disc(g, x, y, R * 0.34, c(ink.soil, 0.9), 0.35);
      } else at(g, x, y, s * (i === last + 1 ? 1 : 0.8), () => {
        // A bud. The next one to be read shows its colour already.
        leaf(g, 0, 5, 11, 3.6, -Math.PI / 2, i === last + 1 ? c(ink.sun, 0.8, 0.66) : c(ink.fresh, 0.7), 0.45);
        for (const turn of [-2, -1.14]) leaf(g, 0, 5, 7.6, 2.4, turn, middling, 0.35);
      });
    }
  };
  /** Two twigs grow round it from below, and where they meet they flower. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    if (!light) glow(g, 0, 0, R + 16, ink.lamp, 0.2 * p);
    const n = 9;
    for (const side of [-1, 1]) {
      const point = (u: number, r: number) => [Math.cos(Math.PI / 2 - side * u * 2.7) * r, Math.sin(Math.PI / 2 - side * u * 2.7) * r];
      const grown = Math.min(1, p * 1.3);
      const way: number[] = [];
      for (let u = 0; u <= grown; u += 0.05) way.push(...point(u, R + 1.8));
      if (way.length) stem(g, c(ink.bark, 0.86), 1.2, ...way);
      for (let i = 0; i < n; i++) {
        const u = (i + 0.4) / n;
        const out = smooth((grown - u) / 0.16);
        if (!out) continue;
        const [x, y] = point(u, R + 1.8);
        const along = Math.PI / 2 - side * u * 2.7 - side * (Math.PI / 2);
        for (const lean of [-0.7, 0.55]) leaf(g, x, y, 7 * out, 2.5 * out, along + side * lean * (lean > 0 ? -1 : -1), [deep, middling, fresh][(i + (lean > 0 ? 1 : 0)) % 3], 0.3);
      }
    }
    const bloom = smooth((p - 0.72) / 0.28);
    if (!bloom) return;
    for (const [a, size, tint] of [[Math.PI / 2, 5.4, ink.sun], [Math.PI * 0.62, 3.8, ink.coral], [Math.PI * 0.38, 3.8, ink.coral]] as const) at(g, Math.cos(a) * (R + 3), Math.sin(a) * (R + 3), bloom, () => {
      for (let k = 0; k < 8; k++) leaf(g, 0, 0, size, size * 0.34, (k / 8) * TAU, c(tint, 0.9, 0.74), 0.3);
      disc(g, 0, 0, size * 0.3, tint === ink.sun ? c(ink.soil, 0.9) : white, 0.3);
    });
  };

  return {
    ...overgrownPlaces(plants, garden, city),
    facts: [
      (g) => (beans(g, -8, 0, 17, 42, 11), sunflower(g, 14, 0, 34, 0.6)),
      (g) => trafficLight(g, -4, 0, 0.5),
      (g) => (bench(g, 0, 0, 1), bird(g, -9, -21.6, 0.9), plate(g, 4, -14.4, 9, 3, 0.4, light ? tone(0.6, ink.blue) : c(ink.blue), 0.4)),
    ],
    perch,
    panel,
    key,
    welcome,
    working,
    timer,
    strip,
    parts,
    medal,
  };
}
