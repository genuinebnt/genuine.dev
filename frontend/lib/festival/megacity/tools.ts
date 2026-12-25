import { TAU, glow, seeded, smooth, type Pen } from "../look";
import { WELCOME, assistantStar, thinningOut } from "../onTools";
import { passed, traveller } from "../strip";
import type { Vista } from "../vista";
import type { WorldTools } from "../worldTools";
import type { giantCat } from "./cat";
import { netrunner } from "./netrunner";
import { megaOutskirts } from "./outskirts";
import type { smallCity } from "./small";
import type { Town } from "./town";
import { megaVaults } from "./vaults";

/** Seconds in which the light round the assistant's star goes round once. */
const ROUND = 2.2;

/** Megacity on the pages beyond Home and on the site's own tools. `shelf` is beside the title of Articles. */
export function megaTools(town: Town, small: ReturnType<typeof smallCity>, cat: ReturnType<typeof giantCat>, shelf: Vista): WorldTools {
  const { look, light, ink, c, box, shine, people, homes, pens } = town;
  const { ground } = look;
  const { line, form, draw, disc, plate, at, lamp } = pens;
  const { somebody } = people;
  const { chair, cube, runner, beam, TINTS } = netrunner(town);
  const steel = c(ink.steel, 0.94, 0.56);
  const sitting = (g: Pen, x: number, high: number) => cat(g, x, 0, high, 0.11);

  // ── ⌘K and what else opens over a page ──
  /** A netrunner at work: whoever looks for something here sends them to get it. */
  const perch = (g: Pen) => {
    at(g, -52, 0, 1.32, () => chair(g, 0, 1, 0.4));
    for (const [x, y, w, h, tint] of [[-13, -62, 23, 16, ink.cyan], [-9, -42, 27, 19, ink.sign]] as const) {
      if (!light) glow(g, x + w / 2, y + h / 2, w * 0.8, tint, 0.26);
      plate(g, x, y, w, h, 1.2, c(ink.line, 0.9, 0.1), 0.6);
      const q = seeded(Math.round(-y));
      for (let v = 3; v < h - 2; v += 2.8) box(g, x + 2.4, y + v, (w - 6) * (0.25 + q() * 0.75), 1.2, shine(tint, light ? 0.95 : 0.6 + q() * 0.4));
    }
    draw(g, "M4-23L4 0M-3 0L11 0M0-46L0-42", 1.4, steel);
    homes.plant(g, 20, 0.4, 15, seeded(12));
    for (const [x, y, s, tint] of [[-92, -30, 0.62, 0], [-108, -44, 0.5, 1], [-114, -22, 0.42, 2]] as const) cube(g, x, y, s, TINTS[tint], x);
    draw(g, "M-88-31L-76-32M-103-42L-92-33M-110-23L-96-29", 0.5, beam(ink.cyan, 0.6));
  };
  /** The cable that comes out of the window, along its edge, with light running in it. */
  const panel: WorldTools["panel"] = (g, { r }) => {
    const from = r + 2;
    draw(g, `M${from} 0C${from + 14}-7 ${from + 26} 1 ${from + 40}-2.6C${from + 54}-6 ${from + 62}-1 ${from + 74}-1.8`, 2.2);
    draw(g, `M${from} 0C${from + 14}-7 ${from + 26} 1 ${from + 40}-2.6C${from + 54}-6 ${from + 62}-1 ${from + 74}-1.8`, 1.3, c(ink.red, 0.92, 0.8));
    plate(g, from + 73, -4.4, 11, 5, 1, c(ink.line, 0.88, 0.24), 0.5);
    lamp(g, from + 81, -1.9, 0.9, ink.cyan, 1, 6);
    cube(g, from + 101, -7.4, 0.78, ink.cyan, 0.5);
  };
  const key: WorldTools["key"] = (g, w, index) => {
    if (index % 2) return small.tower(g, w - 13, 6, 6.4, index + 3);
    for (const [i, tint] of TINTS.entries()) lamp(g, 6 + i * 4, -1.4, 1.2, tint, 1, 4);
  };

  // ── The assistant ──
  const welcome = (g: Pen) => {
    const half = WELCOME / 2;
    g.fillStyle = thinningOut(g, -half, WELCOME, light ? [120, 170, 188] : [60, 120, 140], 0.9);
    g.fillRect(-half, -1.6, WELCOME, 1.4);
    // On this side the city, on the other what it knows; and somebody between them.
    for (const [x, w, h, seed] of [[-112, 9, 17, 4], [-102, 11, 28, 9], [-90, 8, 21, 13], [-81, 12, 34, 22], [-68, 9, 19, 5]]) at(g, 0, -1.6, 1, () => small.tower(g, x, w, h, seed));
    at(g, -46, -1.6, 1, () => sitting(g, 0, 25));
    for (const [x, h, tint] of [[60, 16, 1], [73, 28, 0], [86, 20, 0], [98, 12, 2]] as const) {
      const G = g.createLinearGradient(0, -h, 0, 0);
      G.addColorStop(0, beam(TINTS[tint], 0.6));
      G.addColorStop(1, beam(TINTS[tint], 0.14));
      form(g, `M${x}-1.6L${x}-${h}L${x + 9}-${h}L${x + 9}-1.6Z`, G, 0);
      form(g, `M${x}-${h}L${x + 2}-${h + 2.4}L${x + 11}-${h + 2.4}L${x + 9}-${h}Z`, beam(TINTS[tint], 0.8), 0);
      draw(g, `M${x}-1.6L${x}-${h}L${x + 9}-${h}L${x + 9}-1.6`, 0.7, beam(TINTS[tint], 0.95));
      for (let y = 4; y < h - 2; y += 4) box(g, x + 1.8, -y - 1.6, 2 + ((x + y) % 4), 1, beam(TINTS[tint], 0.9));
    }
    runner(g, 46, -1.6, 19, 0.6);
    // A stall with nothing for sale but answers.
    at(g, 29, -1.6, 1, () => {
      plate(g, -6, -11, 12, 11, 0.8, c(ink.steel, 0.86, 0.4), 0.45);
      box(g, -4.6, -8, 9.2, 3.8, light ? "#fff0c8" : "#ffd894");
      homes.person(g, 0.4, -3, 5.2, ink.violet);
      box(g, -6.8, -4.6, 13.6, 1.3, c(ink.cloth, 0.96, 0.72));
      for (let i = 0; i < 5; i++) form(g, `M${-7 + i * 2.8}-11L${-4.2 + i * 2.8}-11L${-4.2 + i * 2.8}-9.2Q${-5.6 + i * 2.8}-7.8 ${-7 + i * 2.8}-9.2Z`, c(i % 2 ? ink.cloth : ink.cyan, 0.92, 0.76), 0.25);
      if (!light) glow(g, 0, -17, 11, ink.cyan, 0.4);
      form(g, "M-5-21.4L5-21.4Q6.4-21.4 6.4-20L6.4-15.8Q6.4-14.4 5-14.4L1.4-14.4L-.8-12L-1.2-14.4L-5-14.4Q-6.4-14.4-6.4-15.8L-6.4-20Q-6.4-21.4-5-21.4Z", light ? c(ink.cyan, 0.9) : `rgb(${ink.cyan})`, 0.45);
      for (const dx of [-3, 0, 3]) disc(g, dx, -17.9, 0.85, light ? "#fff" : "rgb(12,30,40)", 0);
    });
  };
  /** The star with light going round it, on two ways that cross. */
  const working = (g: Pen, t: number) => {
    for (const [i, tint] of [ink.cyan, ink.sign].entries()) at(g, 0, 0, 1, () => {
      g.strokeStyle = shine(tint, 0.34);
      g.lineWidth = 0.7;
      g.beginPath();
      g.ellipse(0, 0, 13, 5.4, 0, 0, TAU);
      g.stroke();
      const a = (t / ROUND + i * 0.5) * TAU;
      for (let k = 0; k < 7; k++) {
        const b = a - k * 0.16;
        disc(g, Math.cos(b) * 13, Math.sin(b) * 5.4, 1.6 - k * 0.18, shine(tint, 1 - k * 0.13), 0);
      }
    }, i ? 0.7 : -0.7);
    at(g, 0, 0, 1.1, () => assistantStar(g, look));
  };

  // ── Along the top of the page: the city grows as far as one has read ──
  const strip: WorldTools["strip"] = (g, w, p) => {
    const tip = traveller(w, p, 40, 44);
    const q = seeded(15);
    for (let x = 3, i = 0; x < w - 46; i++) {
      const [wide, h, gap] = [4 + q() * 6, 3 + q() ** 1.6 * 9, q() < 0.24 ? 8 + q() * 16 : 0.7];
      const up = passed(x, tip - 46, 40);
      if (up) at(g, 0, 0.2, 1, () => small.tower(g, x, wide, h * up, i + 60, 0.72));
      x += wide + gap;
    }
    // At the end of the page its line goes up to orbit.
    const there = smooth((p - 0.95) / 0.05);
    if (there) at(g, w - 15, 0.2, 1, () => {
      small.orbitLift(g, 0, 7.4 * there, 5);
      lamp(g, 0, -11, 1.1, ink.sign, there, 8);
    });
    small.train(g, tip - 42, 0.4, 13, 3);
  };

  // ── What reading earns ──
  /** The lift to orbit beside the parts of a series: each part is a stop, and the cabin waits at the next one. */
  const parts: WorldTools["parts"] = (g, x, foot, rows, phone) => {
    const last = rows.findLastIndex(({ read }) => read);
    const reached = last < 0 ? 0 : rows[last].y;
    const s = phone ? 0.74 : 1;
    for (const side of [-1.7, 1.7]) {
      draw(g, `M${x + side * s}-8L${x + side * s} ${foot}`, 0.9, c(ink.steel, 0.6, 0.4));
      if (reached) draw(g, `M${x + side * s}-8L${x + side * s} ${reached}`, 1.1, light ? c(ink.cyan, 0.95) : shine(ink.cyan, 0.95));
    }
    for (let y = -4; y < foot - 4; y += 9) if (rows.every((row) => Math.abs(row.y - y) > 9)) draw(g, `M${x - 1.7 * s} ${y}l${3.4 * s} 0`, 0.6, y < reached ? c(ink.cyan, 0.9) : c(ink.steel, 0.5, 0.36));
    for (const [i, { y, read }] of rows.entries()) {
      const isNext = i === last + 1;
      disc(g, x, y, 8 * s, ground, 0);
      if (isNext) {
        // The cabin, with somebody in it who is on their way.
        if (!light) glow(g, x, y, 15 * s, ink.lamp, 0.55);
        plate(g, x - 6 * s, y - 7 * s, 12 * s, 14 * s, 3 * s, light ? "#fff0c8" : "#ffd894", 0.7);
        draw(g, `M${x - 6 * s} ${y + 1.6 * s}l${12 * s} 0`, 0.7, c(ink.sign, 0.95, 0.9));
        homes.person(g, x, y + 6 * s, 10 * s, ink.red);
        continue;
      }
      plate(g, x - 6.4 * s, y - 3.6 * s, 12.8 * s, 7.2 * s, 2 * s, read ? c(ink.cloth, 0.97, 0.66) : c(ink.steel, 0.3, 0.24), read ? 0.7 : 0.45);
      for (const dx of [-3.6, 0, 3.6]) {
        if (read && !light) glow(g, x + dx * s, y, 5 * s, ink.cyan, 0.4);
        box(g, x + (dx - 1.1) * s, y - 1.4 * s, 2.2 * s, 2.8 * s, read ? (light ? c(ink.cyan, 0.95) : `rgb(${ink.cyan})`) : shine(ink.line, 0.26));
      }
    }
  };
  /** The ring of a station closes round it, one window after the other, and two ships come in. */
  const medal: WorldTools["medal"] = (g, R, p) => {
    const r = R + 3.4;
    if (!light) glow(g, 0, 0, R + 16, ink.cyan, 0.24 * p);
    const to = -Math.PI / 2 + TAU * Math.min(1, p * 1.2);
    for (const [width, colour] of [[4.4, line], [3.2, c(ink.cloth, 0.97, 0.66)]] as const) {
      g.strokeStyle = colour;
      g.lineWidth = width;
      g.beginPath();
      g.arc(0, 0, r, -Math.PI / 2, to);
      g.stroke();
    }
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = -Math.PI / 2 + ((i + 0.5) / n) * TAU;
      if (a > to) break;
      disc(g, Math.cos(a) * r, Math.sin(a) * r, 0.85, i % 4 ? (light ? c(ink.cyan, 0.95) : `rgb(${ink.cyan})`) : `rgb(${ink.red})`, 0);
    }
    const dock = smooth((p - 0.6) / 0.4);
    if (!dock) return;
    for (const a of [-2.24, -0.9]) at(g, Math.cos(a) * (r + 4 + (1 - dock) * 10), Math.sin(a) * (r + 4 + (1 - dock) * 10), dock, () => form(g, "M-3.6 0L2.6-2.4L1.4 0L2.6 2.4Z", c(ink.sign, 0.95, 0.86), 0.45), a + Math.PI);
  };

  return {
    ...megaOutskirts(town, small),
    ...megaVaults(town),
    // On a phone there is room for this much: two towers, and the cat between them.
    shelf: { ...shelf, few: [[-34, (g) => small.tower(g, -9, 18, 60, 9)], [31, (g) => small.tower(g, -11, 22, 44, 22)], [-17, (g) => small.tower(g, -6, 12, 34, 14)], [3, (g) => sitting(g, 0, 40)]], fewMove: (g, put, t) => put(3, (at0) => town.traffic.car(at0, -44 + ((t * 7) % 88), -52, 11, 1, ink.red)) },
    facts: [
      (g) => (small.tower(g, -21, 14, 44, 9), small.tower(g, -6, 10, 26, 14), sitting(g, 15, 33)),
      (g) => at(g, 0, 0, 1.06, () => chair(g, 0, 0, 1)),
      (g) => (small.orbitLift(g, 0, 26, 24), somebody(g, 24, 0, -16, { coat: ink.sign, legs: ink.steel, hat: "cap" }, { near: 0.9 })),
    ],
    perch,
    panel,
    key,
    welcome,
    working,
    strip,
    parts,
    medal,
  };
}
