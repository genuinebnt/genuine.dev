import type { MakeOwnPage } from "../../costume";
import { folk, handOf, type Clothes } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix, paints } from "../../paint";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

type Spot = readonly [number, number];

/** Where the wall meets the floor, how high a counter is, and where its board is. */
const FLOOR = -12;
const TOP = -23;
const BOARD = TOP - 3.4;
/** Where the long counter stands. Its end looks at the oven. */
const LONG = { x: -190, w: 274 };
const END = LONG.x + LONG.w;
/** The mouth of the oven, and where in it a letter stands. */
const OVEN = { x: 158, y: -49, w: 52 };
const HEARTH = { x: OVEN.x + 21, y: OVEN.y + 14 };
const RACK = { x: 88, w: 38, y: -47 };
/** How deep under the counter the next one is waiting to be baked. */
const UNDER = { x: 60, y: -6.6 };
/** The word on the counter. One letter of it is always missing: it is in the oven. */
const WORD = "MERRY";
const MISSING = 4;
const LETTERS = { x: -2, every: 19, y: BOARD - 8.4, size: 18 };
/** When the missing one goes in, comes out and is in its place, and when all five have had their icing. */
const BAKES = { in: 7.4, out: 32.4, there: 38.2 };
const ICING = { at: [5.4, 12, 18.6, 25.2, 39.4], takes: 5.2 } as const;
/** At the end of the minute the four that are left go under the counter, and four new ones come up. */
const AWAY = { from: 53.9, every: 0.5 };
const ANEW = { from: 56.7, every: 0.66 };
/** How icing is laid on them: in one go, without lifting the bag. */
const STROKES: Record<string, readonly Spot[]> = {
  M: [[-5.2, 5.4], [-5.2, -5.4], [0, 2], [5.2, -5.4], [5.2, 5.4]],
  E: [[3.6, -5.4], [-3.4, -5.4], [-3.4, 0], [3, 0], [-3.4, 0], [-3.4, 5.4], [3.6, 5.4]],
  R: [[-3.9, 5.4], [-3.9, -5.4], [1, -5.4], [3.3, -4.2], [3.5, -2.4], [2.4, -0.4], [-3, 0.2], [0.6, 0.2], [4, 5.4]],
  Y: [[-4.9, -5.4], [0, 0.6], [4.9, -5.4], [0, 0.6], [0, 5.4]],
};
/** The small one at the end of the counter, on a crate: when the Y falls, when it is sat down with, bite after bite, and when it has never happened. */
const CHILD = { x: 93, s: -23, crate: 8 };
const FALLS = 48.9;
const SITS = 50.6;
const BITES = [51.8, 53.1, 54.4, 55.7] as const;
const CLIMBS = 58.8;
/** The rails with the cutters: every letter there is, and further on what else a word may need. */
const RAILS = [
  { x: -113, rows: ["ABCDEFGHIJKLM", "NOPQRSTUVWXYZ"] },
  { x: -536, rows: ["0123456789", "{}[]&?!;#@"] },
] as const;
const ROWS = [-99.4, -82] as const;
const APART = 16.4;

const WARM: Rgb = [255, 158, 82];
const during = (t: number, from: number, to: number) => smooth((t - from) / (to - from));
const between = (a: number, b: number, share: number) => a + (b - a) * share;
const placeOf = (i: number) => LETTERS.x + i * LETTERS.every;
/** Where something is at `t`, if it is at each of these places at its time. */
const onTheWay = (t: number, stops: readonly (readonly number[])[]) => {
  const next = stops.findIndex(([at]) => at > t);
  if (next < 1) return stops[next < 0 ? stops.length - 1 : 0].slice(1);
  const [a, b] = [stops[next - 1], stops[next]];
  const share = during(t, a[0], b[0]);
  return a.slice(1).map((v, i) => between(v, b[i + 1], share));
};
/** What the baker does: where they stand, which way they look (-1 to 1), how far in front of them the peel is and how high, and whether it is at work (1) or stands on the floor (0). */
const BAKER: readonly (readonly number[])[] = [
  [0, 112, -1, 52, UNDER.y, 1],
  [2.4, 134, -1, 31, UNDER.y, 1],
  [3.6, 135, -1, 31, -36, 1],
  [5, 135, 1, 31, -36, 1],
  [6.7, 134, 1, 45, -37, 1],
  [BAKES.in, 134, 1, 45, HEARTH.y, 1],
  [9, 128, 1, 26, HEARTH.y, 1],
  [10.6, 125, 1, 26, HEARTH.y, 0],
  [29, 125, 1, 26, HEARTH.y, 0],
  [30.4, 128, 1, 26, HEARTH.y, 1],
  [31.8, 134, 1, 45, HEARTH.y, 1],
  [BAKES.out, 134, 1, 45, HEARTH.y, 1],
  [33, 134, 1, 45, -37, 1],
  [34.4, 138, 1, 31, -42, 1],
  [35.8, 138, -1, 31, -48, 1],
  [37.3, 117, -1, 43, -48, 1],
  [BAKES.there, 117, -1, 43, BOARD, 1],
  [38.6, 117, -1, 43, BOARD, 1],
  [40, 134, -1, 30, BOARD, 1],
  [41.4, 140, -1, 26, BOARD, 0],
  [42.6, 141, -1, 26, BOARD, 0],
  [43.6, 142, 1, 26, BOARD, 0],
  [51.8, 142, 1, 26, BOARD, 0],
  [52.6, 142, -1, 26, BOARD, 0],
  [54.4, 134, -1, 31, UNDER.y, 1],
  [56.4, 112, -1, 52, UNDER.y, 1],
  [60, 112, -1, 52, UNDER.y, 1],
];

/** Glossary: the bakery that bakes only letters. If one is missing in a word, it is in the oven. */
export const bakery: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, somebody, limb, wool, window, snowOn, steam, cord, pool } = festive(look);
  const { form, draw, disc, plate, at, label, inside } = pens;
  const RAW: Rgb = pick([246, 226, 188], [220, 200, 168]);
  const DONE: Rgb = pick([206, 138, 74], [192, 124, 70]);
  const VIOLET: Rgb = pick([96, 92, 170], [10, 8, 30]);
  const icing = light ? "#fffdf8" : "rgb(244,234,230)";
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  const FONT = "900 {} ui-rounded, system-ui, sans-serif";
  /** A letter as an outline of its own, `width` thick. */
  const outline = (g: Pen, t: string, x: number, y: number, size: number, width: number, colour: string) => {
    g.font = FONT.replace("{}", `${size}px`);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.lineWidth = width;
    g.strokeStyle = colour;
    g.strokeText(t, x, y);
  };
  /** A biscuit is the letter once more, thicker, underneath itself. `rim` is how much of the fire is on its right side. */
  const biscuit = (g: Pen, t: string, size: number, dough: Rgb, rim = 0) => {
    if (rim > 0) outline(g, t, size * 0.045, -size * 0.01, size, size * 0.2, shine(WARM, rim));
    outline(g, t, 0, size * 0.03, size, size * 0.21, c(mix(dough, ink.bark, 0.45), 0.95, 0.84));
    outline(g, t, 0, 0, size, size * 0.12, c(dough, 1, 0.96));
    label(g, t, 0, -size * 0.06, size, c(dough, 1, 0.96), FONT);
  };
  const letter = (g: Pen, t: string, x: number, y: number, size: number, isIced: boolean) => at(g, x, y, 1, () => {
    biscuit(g, t, size, DONE);
    if (isIced) outline(g, t, 0, 0, size, size * 0.055, icing);
  });

  // ── The shop, which is white and blue: only the oven is warm ──
  const wall = (g: Pen, from: number) => {
    const G = g.createLinearGradient(-200, 0, 190, 0);
    G.addColorStop(0, light ? c(mix(ink.cloth, ink.blue, 0.34), 0.86) : "rgb(32,40,72)");
    G.addColorStop(1, light ? c(mix(ink.cloth, ink.blue, 0.2), 0.8) : "rgb(50,50,78)");
    box(g, from, -124, RIGHT - from, 124 + FLOOR, G);
    // Tiles up to the height of a hand, white and one in five blue.
    const q = seeded(12);
    for (let y = -59.4; y < FLOOR - 6; y += 9.4) for (let x = Math.ceil(from / 9.4) * 9.4; x < RIGHT; x += 9.4) {
      const isBlue = q() < 0.2;
      plate(g, x + 0.4, y + 0.4, 8.6, 8.6, 0.5, isBlue ? c(ink.blue, 0.5, 0.4) : light ? c(ink.cloth, 1) : shine([170, 184, 226], 0.17), 0);
    }
    box(g, from, -61.6, RIGHT - from, 2.2, c(ink.blue, 0.8, 0.44));
    box(g, from, FLOOR - 3, RIGHT - from, 3, c(ink.blue, 0.7, 0.36));
    const { x, w } = OVEN;
    box(g, x + 14, -124, 24, 50, c(ink.brick, 0.8, 0.5));
    for (let y = -121; y < -84; y += 6) box(g, x + 14, y, 24, 0.5, shine(ink.cream, light ? 0.4 : 0.14));
    // The shade of all this lies to the left of it.
    form(g, `M${x - 24} ${FLOOR}L${x - 24} -50C${x - 24} -92 ${x + w} -92 ${x + w} -52L${x + w} ${FLOOR}Z`, shine(VIOLET, light ? 0.13 : 0.3), 0);
    form(g, `M${RACK.x - 5} ${FLOOR}L${RACK.x - 5}-56L${RACK.x + RACK.w - 5}-56L${RACK.x + RACK.w - 5} ${FLOOR}Z`, shine(VIOLET, light ? 0.09 : 0.2), 0);
    if (!light) glow(g, x + 20, -44, 180, WARM, 0.34);
    // The wall is only thought of: it thins out upwards and to the right.
    g.save();
    g.globalCompositeOperation = "destination-out";
    const up = g.createLinearGradient(0, -124, 0, -98);
    up.addColorStop(0, "rgba(0,0,0,1)");
    up.addColorStop(1, "rgba(0,0,0,0)");
    box(g, from, -124, RIGHT - from, 26, up);
    const right = g.createLinearGradient(RIGHT - 34, 0, RIGHT, 0);
    right.addColorStop(0, "rgba(0,0,0,0)");
    right.addColorStop(1, "rgba(0,0,0,.95)");
    box(g, RIGHT - 34, -124, 34, 124 + FLOOR, right);
    g.restore();
  };
  /** Stone flags, which get larger towards us, and the light of the fire on them. */
  const ground = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, FLOOR, 0, 1);
    G.addColorStop(0, light ? c(ink.stone, 0.5) : "rgb(42,46,72)");
    G.addColorStop(1, light ? c(ink.stone, 0.28) : "rgb(28,32,56)");
    box(g, from, FLOOR, RIGHT - from, 1 - FLOOR, G);
    for (const y of [-9.4, -5.4]) box(g, from, y, RIGHT - from, 0.5, shine(ink.line, light ? 0.22 : 0.14));
    for (let i = Math.floor((from - 60) / 21); i < 24; i++) {
      const lies = (y: number) => 60 + i * 21 * (1 + (y - FLOOR) / 34);
      draw(g, `M${lies(FLOOR)} ${FLOOR}L${lies(1)} 1`, 0.5, shine(ink.line, light ? 0.22 : 0.14));
    }
    if (!light) (pool(g, 150, -4, 120, WARM, 0.5, 9), pool(g, 172, -5, 44, [255, 196, 120], 0.4, 5));
  };
  /** One cutter on its hook. `gold` is how much it glows: then its letter is being made. */
  const cutter = (g: Pen, t: string, x: number, y: number, gold = 0, swings = 0) => {
    if (!light && gold > 0) glow(g, x, y + 9.4, 17, ink.lamp, 0.6 * gold);
    at(g, x, y, 1, () => {
      draw(g, "M0 0L0 3.4", 0.5);
      outline(g, t, 0, 9.4, 12, 3, c(mix(ink.line, ink.bark, gold), 0.7, 0.3 + gold * 0.3));
      outline(g, t, 0, 9.4, 12, 1.6, c(mix(pick([204, 208, 222], [150, 158, 190]), pick([240, 178, 44], [255, 206, 98]), gold), 1, 0.84 + gold * 0.16));
      label(g, t, 0, 8.7, 12, `rgb(${mix(pick([206, 220, 236], [38, 42, 70]), pick([255, 240, 190], [110, 72, 50]), gold).map(Math.round)})`, FONT);
    }, swings);
  };
  const cutters = (g: Pen, from: number) => {
    for (const { x, rows } of RAILS) rows.forEach((row, r) => {
      const long = (row.length - 1) * APART + 22;
      if (x + long < from) return;
      box(g, x - 11, ROWS[r] - 2, long, 2, wood(0.96));
      // The four of this word move, so they are not in here.
      [...row].forEach((t, i) => !WORD.includes(t) && cutter(g, t, x + i * APART, ROWS[r]));
    });
  };
  const counter = (g: Pen, x: number, w: number, tint: Rgb) => {
    plate(g, x + 2, TOP, w - 4, -TOP - 4, 1, c(tint, 0.94, 0.6), 0.6);
    for (let v = x + 9; v < x + w - 20; v += 28.4) plate(g, v, TOP + 6, 22, 9, 1, c(tint, 0.76, 0.44), 0.5);
    if (!light) {
      const G = g.createLinearGradient(x, 0, x + w, 0);
      G.addColorStop(0.3, shine([10, 10, 34], 0.42));
      G.addColorStop(1, shine([10, 10, 34], 0));
      box(g, x + 2, TOP, w - 4, -TOP - 4, G);
    }
    plate(g, x, BOARD, w, 4.4, 1.2, wood(1, mix(ink.wood, ink.cream, 0.4)), 0.6);
    for (let v = x + 5; v < x + w - 8; v += 9.4) draw(g, `M${v} ${TOP + 1}q4.7 4 9.4 0`, 1.3, c(tint === ink.red ? ink.pine : ink.red, 0.95, 0.84));
  };
  const longCounter = (g: Pen) => {
    counter(g, LONG.x, LONG.w, ink.pine);
    if (light) return;
    const G = g.createLinearGradient(-60, 0, END, 0);
    G.addColorStop(0, shine(WARM, 0));
    G.addColorStop(1, shine(WARM, 0.9));
    box(g, -60, BOARD, END + 59, 0.9, G);
    draw(g, `M${END - 2.3} ${TOP + 2}L${END - 2.3}-4.6`, 1, shine(WARM, 0.8));
  };
  /** The slate behind the word. Every letter has its place on it in chalk, so everybody sees which one is not there. */
  const slate = (g: Pen, t: number) => {
    const [x, w, high] = [LETTERS.x - 13, LETTERS.every * 4 + 23.4, 20.4];
    plate(g, x, BOARD - high, w, high, 1.4, wood(0.94), 0.6);
    plate(g, x + 1.6, BOARD - high + 1.6, w - 3.2, high - 1.6, 0.8, pick("rgb(66,78,96)", "rgb(30,36,56)"), 0.4);
    if (!light) box(g, x + w - 1.2, BOARD - high + 1, 0.9, high - 1, shine(WARM, 0.7));
    g.save();
    g.setLineDash([1.8, 1.5]);
    const waits = 0.62 + 0.3 * Math.sin((t / 60) * TAU * 15);
    [...WORD].forEach((l, i) => outline(g, l, placeOf(i), LETTERS.y, LETTERS.size, i === MISSING ? 1 : 0.7, shine(i === MISSING ? [255, 226, 150] : [236, 240, 250], i === MISSING ? waits : 0.5)));
    g.restore();
  };
  const oven = (g: Pen) => {
    const { x, y, w } = OVEN;
    const foot = FLOOR + 4;
    // A brick dome with a chimney, older than the house.
    form(g, `M${x - 14} ${foot}L${x - 14} ${y - 6}C${x - 14} ${y - 46} ${x + w + 14} ${y - 46} ${x + w + 14} ${y - 6}L${x + w + 14} ${foot}Z`, c(ink.brick, 0.9, 0.58), 0.8);
    inside(g, `M${x - 13} ${foot}L${x - 13}-90L${x + w + 13}-90L${x + w + 13} ${foot}Z`, () => {
      for (let r = 0; r < 13; r++) for (let i = 0; i < 9; i++) {
        const [bx, by] = [x - 20 + i * 11 + (r % 2) * 5.5, y - 37 + r * 6];
        if (Math.hypot((bx + 5 - x - w / 2) / 40, Math.min(0, by - y + 6) / 30) < 1) draw(g, `M${bx} ${by}l10 0`, 0.5, shine(ink.cream, light ? 0.5 : 0.18));
      }
    });
    if (!light) glow(g, x + w / 2, y + 2, 46, WARM, 0.5);
    form(g, `M${x - 4} ${y + 18}L${x - 4} ${y - 8}C${x - 4} ${y - 28} ${x + w + 4} ${y - 28} ${x + w + 4} ${y - 8}L${x + w + 4} ${y + 18}Z`, c(ink.stone, 0.92, 0.6), 0.7);
    if (!light) draw(g, `M${x - 0.8} ${y + 15}L${x - 0.8} ${y - 7.4}C${x - 0.8} ${y - 24} ${x + w + 0.8} ${y - 24} ${x + w + 0.8} ${y - 7.4}L${x + w + 0.8} ${y + 15}`, 1.6, shine(WARM, 0.8));
    plate(g, x - 8, y + 16, w + 16, 4, 1, c(ink.stone, 1, 0.76), 0.5);
    if (!light) box(g, x - 4, y + 16.2, w + 8, 0.9, shine([255, 206, 140], 0.9));
    // Logs below it.
    form(g, `M${x + 6} ${foot}L${x + 6} -20C${x + 6} -28 ${x + w - 6} -28 ${x + w - 6} -20L${x + w - 6} ${foot}Z`, c(ink.line, 0.8, 0.2), 0.6);
    for (const [a, b] of [[14, -3.6], [22, -3.6], [30, -3.6], [38, -3.6], [18, -10], [26, -10], [34, -10]]) (disc(g, x + a, foot + b, 3.7, wood(0.95), 0.4), disc(g, x + a, foot + b, 1.7, wood(0.7, ink.cream), 0.3));
    // It has dressed up as well.
    at(g, x + w / 2, y - 29.6, 1, () => {
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * TAU;
        disc(g, Math.cos(a) * 4.7, Math.sin(a) * 4.7, 1.7, c(i % 2 ? ink.pine : mix(ink.pine, ink.line, 0.24), 0.95, 0.7), 0);
        if (i % 4 === 1) disc(g, Math.cos(a) * 4.7, Math.sin(a) * 4.7, 0.8, c(ink.red, 1, 0.9), 0);
      }
      form(g, "M0 4.6C-5 .8-6 6.6 0 4.6C6 6.6 5 .8 0 4.6ZM0 4.6L-2.4 8.6M0 4.6L2.4 8.6", c(ink.red, 1, 0.9), 0.4);
    });
  };
  const iron = c(ink.stone, 0.9, 0.62);
  const rack = (g: Pen, x: number, seed: number, rows: number, w = 44) => {
    const q = seeded(seed);
    for (const v of [x, x + w]) draw(g, `M${v} ${FLOOR + 2}L${v} ${FLOOR - rows * 10.4 - 0.4}`, 1.6, iron);
    for (let i = 0; i < rows; i++) {
      const y = FLOOR - 4 - i * 10.4;
      draw(g, `M${x} ${y}L${x + w} ${y}`, 1.2, iron);
      for (let k = 0; k < Math.floor(w / 8.6); k++) if (q() < 0.88) letter(g, "ABCDEGHKLMNPRSTUWXYZ"[Math.floor(q() * 20)], x + 5 + k * 8.6, y - 3.2, 6.4, q() < 0.6);
    }
    for (const v of [x + 1, x + w - 1]) disc(g, v, FLOOR + 2.6, 1.4, c(ink.line, 0.9, 0.4), 0.3);
  };
  /** Beside the counter the other half of the wish is cooling down. */
  const nextWord = (g: Pen) => {
    const { x, w, y } = RACK;
    rack(g, x, 30, 3, w);
    for (const v of [x, x + w]) draw(g, `M${v}-40L${v} ${y - 11}`, 1.6, iron);
    draw(g, `M${x} ${y}L${x + w} ${y}`, 1.2, iron);
    [..."XMAS"].forEach((t, i) => letter(g, t, x + 5.4 + i * 9.1, y - 4.7, 9, true));
  };
  const sack = (g: Pen, x: number, y: number, s: number, words: string) => at(g, x, y, s, () => {
    if (!light) draw(g, "M-10.4 0C-12.4-8-10.4-18-7.4-21", 1.6, shine(WARM, 0.5));
    form(g, "M-11 0C-13-8-11-18-8-21L8-21C11-18 13-8 11 0Z", light ? c(ink.cream, 0.94) : "rgb(112,96,100)", 0.6 / s);
    form(g, "M-8-21C-10-25 10-25 8-21Z", light ? icing : "rgb(214,190,176)", 0.4 / s);
    draw(g, "M8.6-18C6-14 7-6 8.4-1", 2.6, shine(VIOLET, light ? 0.12 : 0.3));
    label(g, words, 0, -9, 5, light ? "rgb(96,66,44)" : "rgb(46,34,46)", "800 {} ui-serif, Georgia, serif");
  });
  const lamp = (g: Pen, x: number) => {
    draw(g, `M${x}-124L${x}-78`, 0.7);
    if (!light) (glow(g, x, -68, 28, ink.lamp, 0.36), pool(g, x, BOARD + 1, 34, ink.lamp, 0.22, 3));
    form(g, `M${x - 8}-70C${x - 7}-78 ${x + 7}-78 ${x + 8}-70Z`, c(ink.red, 0.94, 0.74), 0.5);
    disc(g, x, -69.4, 2, light ? c(ink.cream) : "rgb(255,226,168)", 0.3, 1.3);
  };

  // ── Those who work here ──
  const warm = folk(paints(look, WARM), { line: WARM, skin: WARM, glass: WARM });
  const allWarm = (who: Clothes): Clothes => ({ ...who, coat: WARM, legs: WARM, hair: WARM, hatInk: WARM, scarf: who.scarf && WARM, stripe: undefined, apron: undefined });
  const works = (coat: Rgb, legs: Rgb, hair?: Rgb): Clothes => ({ coat, legs, hair, hat: "chef", scarf: ink.red, apron: ink.cloth });
  const baker = works([226, 226, 236], ink.blue, [70, 50, 42]);
  const roller = works(ink.red, ink.line, [170, 172, 180]);
  const icer = works(ink.gold, ink.line, [150, 84, 44]);
  const palm = c(ink.skin, 0.95, 0.8);
  /** An arm from a shoulder to where its hand has to be: the elbow is wherever there is room for it. */
  const arm = (g: Pen, [sx, sy]: Spot, [hx, hy]: Spot, k: number, looks: number, sleeve: string) => {
    const [upper, lower, far] = [4.6 * k, 5.2 * k, Math.max(0.1, Math.hypot(hx - sx, hy - sy))];
    const [ux, uy, d] = [(hx - sx) / far, (hy - sy) / far, Math.min(far, (upper + lower) * 0.99)];
    const along = (d * d + upper * upper - lower * lower) / (2 * d);
    const out = Math.sqrt(Math.max(0, upper * upper - along * along)) * (ux * looks < -0.3 ? -looks : looks);
    at(g, sx, sy, k, () => limb(g, `M0 0L${(ux * along - uy * out) / k} ${(uy * along + ux * out) / k}L${(ux * d) / k} ${(uy * d) / k}`, 2.3, sleeve));
    disc(g, sx + ux * d, sy + uy * d, 1.25 * k, palm, 0.4);
  };
  /** Somebody at work: `near` and `far` are the places their hands are at. What they hold is drawn after this, and then what comes back, the near arm over it. */
  const worker = (g: Pen, x: number, y: number, s: number, who: Clothes, { near, far, lean = 0, step = 0.15 }: { near: Spot; far: Spot; lean?: number; step?: number }) => {
    const [k, looks, a] = [Math.abs(s) / 30, Math.sign(s), lean * TAU];
    const shoulder = [x + looks * k * (0.2 + 9.4 * Math.sin(a)), y - k * (12.6 + 9.4 * Math.cos(a))] as const;
    arm(g, shoulder, far, k, looks, c(who.coat, 0.66, 0.54));
    const pose = { lean, step, near: 0, far: 0 };
    if (!light) warm.somebody(g, x + 0.9, y - 0.2, s, allWarm(who), pose);
    somebody(g, x, y, s, who, pose);
    // An apron down to the knees, and it covers the arms the figure has of its own.
    at(g, x, y, k, () => {
      g.scale(looks, 1);
      g.translate(0, -12.6);
      g.rotate(a);
      form(g, "M-3.4.6C-3.8-4-3.6-9-1.8-11.4C-.6-12.2 1.4-12.2 2.4-11.2C3.6-8.6 3.6-4 3.2.6Z", c(who.coat, 0.9, 0.77), 0.55);
      form(g, "M-.4-8.4L3-8.8L3.5-2L4.4 6.6C2.8 7.4-.6 7.4-2.6 6.4L-3-2C-1.6-2.4-.6-3.6-.4-8.4Z", c(ink.cloth, 0.9, 0.74), 0.4);
      draw(g, "M-2.4-11.8L2.6-11.6", 2.2, c(ink.red, 0.9, 0.77));
      if (!light && looks > 0) draw(g, "M3.2-8.6L3.7-2L4.6 6.4", 0.9, shine(WARM, 0.85));
    });
    return () => arm(g, shoulder, near, k, looks, c(who.coat, 0.9, 0.77));
  };

  /** The front of the shop is another story: a window to the street, with those who wait outside. */
  const shopWindow = (g: Pen, x: number) => {
    window(g, x, -112, 74, 46, 0.1, [150, 180, 230]);
    snowOn(g, `M${x + 1}-67Q${x + 24}-73 ${x + 42}-68T${x + 73}-69`, 4);
    inside(g, `M${x}-112L${x + 74}-112L${x + 74}-66.4L${x}-66.4Z`, () => {
      for (const [v, i, s] of [[18, 3, 16], [27, 0, 27], [56, 1, 26]] as const) somebody(g, x + v, -62, s, wool[i], { near: 0.1, far: 0.1, up: true });
    });
    for (const v of [x - 1.6, x + 36, x + 73.4]) box(g, v, -114, 2.4, 50, wood(1, ink.cream));
    for (const y of [-114, -66]) box(g, x - 1.6, y, 77.4, 2.6, wood(1, ink.cream));
  };
  /** The other counters, further into the shop: one sells, one is full. */
  const furtherOn = (g: Pen, from: number) => {
    shopWindow(g, -304);
    if (from < -640) shopWindow(g, -700);
    if (from < -400) (rack(g, -452, 9, 4), rack(g, -396, 21, 4));
    for (const x of [-330, -590]) if (x > from) lamp(g, x);
    const sells = worker(g, -326, -16, 38, works(ink.plum, ink.line), { near: [-313, BOARD - 9], far: [-314, BOARD - 5] });
    counter(g, -346, 78, ink.red);
    letter(g, "O", -305, BOARD - 7, 14, true);
    letter(g, "K", -288, BOARD - 7, 14, true);
    sells();
    if (from < -480) (counter(g, -640, 176, ink.pine), [..."SUGAR"].forEach((t, i) => letter(g, t, -606 + i * 17, BOARD - 7, 14, true)));
  };

  // ── The letter that is missing ──
  const bakedAt = (t: number) => (t > BAKES.there ? 0 : during(t, BAKES.in + 2, BAKES.out - 2));
  /** It stands on something at x, y. `wide` is how much of it is seen while it is turned round. */
  const theMissing = (g: Pen, x: number, y: number, t: number, wide: number, rim: number) => {
    g.save();
    g.translate(x, y - 8.4);
    g.scale(Math.max(0.06, wide), 1);
    biscuit(g, WORD[MISSING], LETTERS.size, mix(RAW, DONE, bakedAt(t)), rim);
    g.restore();
  };
  const mouth = (g: Pen, t: number) => {
    const { x, y, w } = OVEN;
    inside(g, `M${x} ${y + 16}L${x} ${y - 7}C${x} ${y - 23} ${x + w} ${y - 23} ${x + w} ${y - 7}L${x + w} ${y + 16}Z`, () => {
      const deep = g.createRadialGradient(x + w - 5, y + 12, 2, x + w - 5, y + 12, 52);
      for (const [share, colour] of [[0, "rgb(190,74,28)"], [0.34, "rgb(92,32,22)"], [0.75, "rgb(42,17,20)"], [1, "rgb(26,12,18)"]] as const) deep.addColorStop(share, colour);
      box(g, x, y - 26, w, 44, deep);
      // The fire burns at one side, as it does in every good oven, so that whatever is baked stands before the dark.
      for (let i = 0; i < 7; i++) {
        const beat = Math.sin((t / 60) * TAU * (44 + i * 6) + i * 1.9);
        const [fx, high] = [x + w - 13 + i * 2.3, 11 + ((i * 5) % 7) * 2 + beat * 2.6];
        const [tip, foot] = [fx - 3 - high * 0.2 + beat, y + 15];
        form(g, `M${fx - 3.4} ${foot}C${fx - 5} ${foot - high * 0.5} ${fx - 1} ${foot - high * 0.6} ${tip} ${foot - high}C${fx + 2} ${foot - high * 0.8} ${fx + 5} ${foot - high * 0.4} ${fx + 3.6} ${foot}Z`, `rgba(255,${i % 2 ? 196 : 126},${i % 2 ? 88 : 42},.92)`, 0);
      }
      for (let i = 0; i < 9; i++) disc(g, x + w - 15 + i * 2, y + 15 - (i % 2), 1.7, `rgb(${[255, 224, 190][i % 3]},${[120, 70, 52][i % 3]},40)`, 0);
      box(g, x, y + 15.4, w, 1, "rgba(255,150,70,.4)");
      if (t < BAKES.in || t >= BAKES.out) return;
      glow(g, HEARTH.x, HEARTH.y - 9, 18, WARM, 0.5);
      theMissing(g, HEARTH.x, HEARTH.y, t, 1, 0.95);
    });
  };
  /** The baker with the peel, and what is on it. */
  const bakes = (g: Pen, t: number) => {
    const [x, facing, ahead, high, work] = onTheWay(t, BAKER);
    const [looks, wide] = [facing < 0 ? -1 : 1, Math.abs(facing)];
    const carries = t < BAKES.in || (t >= BAKES.out && t < BAKES.there) || t > 58.4;
    // The heat is on their forehead.
    const wipes = during(t, 18, 19) * (1 - during(t, 21.4, 22.4));
    const spot = (v: number, y: number): Spot => [x + v * facing, y];
    const grip = spot(between(9.5, 4, work), -24);
    const blade = spot(between(9.5, ahead, work), between(-52, high + 1.2, work));
    const long = Math.max(0.1, Math.hypot(blade[0] - grip[0], blade[1] - grip[1]));
    const [ux, uy] = [(blade[0] - grip[0]) / long, (blade[1] - grip[1]) / long];
    const holds: Spot = [grip[0] + ux * 6.6, grip[1] + uy * 6.6];
    const near: Spot = [between(holds[0], x + (4.6 + Math.sin((t - 19) * 5) * 1.6) * looks, wipes), between(holds[1], -45, wipes)];
    const step = 0.16 + 0.42 * Math.abs(Math.sin((x - 112) * 0.28)) * work;
    // Under the counter means behind its front.
    inside(g, `M${END} 4L${END} ${BOARD + 1}L-60 ${BOARD + 1}L-60-130L240-130L240 4Z`, () => {
      let hand = () => {};
      at(g, x, 0, 1, () => {
        g.scale(0.4 + 0.6 * wide, 1);
        g.translate(-x, 0);
        hand = worker(g, x, -3, 40 * looks, baker, { near, far: grip, lean: 0.008 + 0.012 * work, step });
      });
      const back = 49 * (0.3 + 0.7 * wide);
      const handle = `M${blade[0]} ${blade[1]}L${blade[0] - ux * back} ${blade[1] - uy * 49}`;
      draw(g, handle, 2.9);
      draw(g, handle, 2, wood(0.98));
      // It is seen from its edge while it carries, and flat while it rests.
      const [flat, half] = [1.9 + (1 - work) * 9.6, Math.max(0.2, wide)];
      at(g, blade[0], blade[1], 1, () => plate(g, -10 * half, -flat / 2, 21 * half, flat, Math.min(3, flat / 2), wood(0.98, mix(ink.wood, ink.cream, 0.18)), 0.5), Math.atan2(uy, ux));
      if (carries) theMissing(g, blade[0], high, t, wide, light ? 0 : 0.7);
      hand();
    });
  };

  // ── The word ──
  /** How far a letter is under the counter: 0 is on it, 1 is out of sight. */
  const goneDown = (i: number, t: number) => {
    if (i === MISSING) return 0;
    const comes = ANEW.from + (3 - i) * ANEW.every;
    return t > comes ? 1 - during(t, comes, comes + 0.6) : during(t, AWAY.from + i * AWAY.every, AWAY.from + (i + 0.9) * AWAY.every);
  };
  /** Where the bag is on letter `i` after `share` of its icing, and the line that is laid until then. */
  const lineOn = (i: number, share: number) => {
    const points = STROKES[WORD[i]];
    const parts = points.slice(1).map((p, n) => Math.hypot(p[0] - points[n][0], p[1] - points[n][1]));
    let left = parts.reduce((a, b) => a + b, 0) * Math.min(1, Math.max(0, share));
    let [d, tip]: [string, Spot] = [`M${points[0].join(" ")}`, points[0]];
    for (const [n, long] of parts.entries()) {
      const part = Math.min(1, left / long);
      tip = [between(points[n][0], points[n + 1][0], part), between(points[n][1], points[n + 1][1], part)];
      d += `L${tip[0].toFixed(2)} ${tip[1].toFixed(2)}`;
      if (part < 1) break;
      left -= long;
    }
    return { d, tip };
  };
  const icedShare = (i: number, t: number) => (t > ANEW.from ? 0 : (t - ICING.at[i]) / ICING.takes);
  const word = (g: Pen, t: number) => [...WORD].forEach((l, i) => {
    const down = goneDown(i, t);
    if (down > 0.98 || (i === MISSING && (t < BAKES.there || t > FALLS - 0.9))) return;
    const foot = down > 0 ? BOARD + 0.6 : 0;
    inside(g, `M-60-90L120-90L120 ${foot}L-60 ${foot}Z`, () => at(g, placeOf(i), LETTERS.y + down * 20, 1, () => {
      biscuit(g, l, LETTERS.size, DONE, light ? 0 : 0.34 + i * 0.12);
      const share = icedShare(i, t);
      if (share > 0) draw(g, lineOn(i, share).d, 1.7, icing);
    }));
  });

  /** The bag, its tip at 0. */
  const bag = (g: Pen, x: number, y: number, turn = 0) => at(g, x, y, 1, () => {
    form(g, "M-.5 .2L-6-8.6C-8.4-12.4-1.6-14.4-.6-10.2L.6-.2Z", icing, 0.5);
    form(g, "M-6-11.6L-8-16.4L-4.4-15.4L-3.2-12.6Z", icing, 0.4);
    form(g, "M-.9 .4L-1.8-2.6L.2-3.2L.8 0Z", c(ink.stone, 1, 0.8), 0.3);
  }, turn);
  const beside = (i: number) => placeOf(i) - 11;
  const JARS = { x: -56, stands: -30 };
  /** The bag stands in a glass when nobody holds it. */
  const GLASS = { x: -20, y: BOARD - 2.4 };
  const ICER: readonly (readonly number[])[] = [
    [0, beside(0), 1], [ICING.at[1] - 1.2, beside(0), 1], [ICING.at[1] - 0.2, beside(1), 1], [ICING.at[2] - 1.2, beside(1), 1], [ICING.at[2] - 0.2, beside(2), 1], [ICING.at[3] - 1.2, beside(2), 1], [ICING.at[3] - 0.2, beside(3), 1],
    [31, beside(3), 1], [32, beside(3) + 5, 1], [38, beside(3) + 5, 1], [ICING.at[4] - 0.2, beside(4), 1], [45, beside(4), 1], [45.5, beside(4) - 4, -1], [48.4, JARS.stands, -1], [50.8, JARS.stands, -1], [51.3, JARS.stands, 1], [52.2, beside(0), 1],
    [AWAY.from, beside(0), 1], [55.6, beside(3), 1], [56.2, beside(4) - 4, 1], [56.7, beside(3), 1], [59.1, beside(0), 1], [60, beside(0), 1],
  ];
  /** The one with the icing: letter after letter, a look into the jars, and then one is missing again. */
  const ices = (g: Pen, t: number): (() => void) => {
    const now = Math.max(0, ICING.at.findLastIndex((from) => t > from - 0.9));
    const [x, facing] = onTheWay(t, ICER);
    const looks = facing < 0 ? -1 : 1;
    const isShocked = during(t, 52.3, 52.5) * (1 - during(t, 53, 53.4));
    const y = -20 - 3.4 * Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 52.3) / 0.5)));
    const hasBag = t > 4.2 && t < 53.4;
    const share = icedShare(now, t);
    const onLetter = (hasBag ? 1 : 0) * during(share, -0.1, 0) * (1 - during(share, 1.02, 1.1));
    const { tip } = lineOn(now, share);
    // Between two letters the bag is held up, so that nothing drips.
    const rests: Spot = [x + looks * 10, -40 - isShocked * 9];
    const squeezes = Math.sin(t * 5) * 0.3 * onLetter;
    const stands = 1 - during(t, 4.2, 4.9) + during(t, 52.9, 53.4);
    const held: Spot = [between(rests[0], placeOf(now) + tip[0], onLetter), between(rests[1], LETTERS.y + tip[1] + squeezes, onLetter)];
    const point: Spot = [between(held[0], GLASS.x, stands), between(held[1], GLASS.y, stands)];
    // The hand has the letter that is just going, or coming.
    const lifts = t < ANEW.from - 0.3 ? Math.min(3, Math.max(0, Math.floor((t - AWAY.from) / AWAY.every))) : Math.max(0, 3 - Math.max(0, Math.floor((t - ANEW.from) / ANEW.every)));
    const brings = during(t, 53.5, AWAY.from) * (1 - during(t, 59.4, 60));
    const fetches = Math.max(during(t, 3.4, 4.2) * (t < 4.3 ? 1 : 0), (t > 53 ? 1 : 0) * (1 - during(t, 53.4, 53.9)));
    const idle: Spot = [x + looks * 8.6, -45];
    let near: Spot = hasBag ? [point[0] - 5 * looks, point[1] - 11.6] : [between(idle[0], placeOf(lifts) - 1, brings), between(idle[1], LETTERS.y - 8 + Math.min(1, goneDown(lifts, t)) * 8, brings)];
    if (!hasBag && fetches > 0) near = [between(near[0], GLASS.x - 5, fetches), between(near[1], GLASS.y - 11.6, fetches)];
    const far: Spot = t > 47.6 && t < 50.8 ? [x - 12, BOARD - 14 - Math.sin((t - 47.6) * 4) * 1.4] : [near[0] + 2.4, near[1] + 4];
    const over = worker(g, x, y, 38 * looks, icer, { near, far, lean: 0.006 + isShocked * -0.02 });
    return () => {
      bag(g, ...point, looks < 0 ? 0.6 : onLetter * 0.1);
      plate(g, GLASS.x - 3.6, BOARD - 9, 6.8, 9, 1, light ? "rgba(214,230,244,.55)" : "rgba(130,146,190,.4)", 0.5);
      over();
    };
  };
  /** At the other end the next dough gets thinner. */
  const rolls = (g: Pen, t: number): (() => void) => {
    const beat = Math.sin((t / 60) * TAU * 14);
    const x = -121 + beat * 9;
    const over = worker(g, x - 11, -16, 38, roller, { near: [x - 0.6, BOARD - 7.6], far: [x + 1, BOARD - 8], lean: 0.03 + beat * 0.008 });
    return () => {
      form(g, `M-150 ${BOARD}Q-151 ${BOARD - 3.6}-146 ${BOARD - 2.8}L${x - 5} ${BOARD - 2.6}Q${x} ${BOARD - 1.4} ${x + 4} ${BOARD - 3.4}Q${x + 7} ${BOARD - 5.4}-100 ${BOARD - 3.6}Q-96 ${BOARD - 3}-97 ${BOARD}Z`, c(RAW, 0.98, 0.94), 0.5);
      at(g, x, BOARD - 6.6, 1, () => {
        disc(g, 0, 0, 4, wood(0.96), 0.5);
        draw(g, "M-2.6-1L2.6-1M-2 1.4L2 1.4", 0.4, wood(0.7, ink.bark));
        disc(g, 0, 0, 1.7, wood(0.9, ink.red), 0.4);
      }, x / 4);
      over();
    };
  };
  /** Jars of sugar pearls for the letters, and one for whoever asks. */
  const jars = (g: Pen) => {
    for (const [x, tint] of [[JARS.x, ink.red], [JARS.x + 10, ink.gold]] as const) {
      plate(g, x, BOARD - 11.6, 8, 11.6, 1.4, light ? "rgba(235,242,250,.7)" : "rgba(150,160,196,.4)", 0.5);
      for (let i = 0; i < 14; i++) disc(g, x + 1.6 + (i % 4) * 1.6, BOARD - 1.6 - Math.floor(i / 4) * 1.8, 0.8, c(tint, 0.96, 0.9), 0);
      box(g, x, BOARD - 13, 8, 2, c(ink.line, 0.86, 0.5));
    }
  };

  /** The Y with what is left of it. */
  const theY = (g: Pen, t: number, x: number, y: number, turn: number) => at(g, x, y, 1, () => {
    const holes: readonly (readonly [number, number, number])[] = [[6.4, -6.4, 6.4], [-6.4, -6.4, 6.8], [0, -3, 7], [0, 6, 7]];
    g.beginPath();
    g.rect(-14, -14, 28, 28);
    holes.forEach(([hx, hy, r], i) => t > BITES[i] && (g.moveTo(hx + r, hy), g.arc(hx, hy, r, 0, TAU)));
    g.clip("evenodd");
    biscuit(g, WORD[MISSING], LETTERS.size, DONE, light ? 0 : 0.7);
    draw(g, lineOn(MISSING, 1).d, 1.7, icing);
  }, turn);
  /** A small one who has been told not to. */
  const child = (g: Pen, t: number) => {
    const { x, s, crate } = CHILD;
    pool(g, x - 4, -1.6, 12, VIOLET, light ? 0.3 : 0.5, 2);
    for (const y of [-10, -6]) plate(g, x - 6, y, 13, 3.6, 0.5, wood(0.9), 0.5);
    for (const v of [x - 6, x + 4.6]) box(g, v, -10, 2.4, 7.6, wood(0.7));
    const isUp = t < SITS || t > CLIMBS + 0.3;
    const hops = t < 4.4 ? 2 * Math.max(0, Math.sin(t * TAU * 0.9)) * (1 - during(t, 2.8, 4.4)) : 0;
    const jumps = 3 * Math.sin(Math.PI * during(t, SITS - 0.4, SITS + 0.4)) + 4 * Math.sin(Math.PI * during(t, CLIMBS - 0.1, CLIMBS + 0.7));
    const y = -2 - (isUp ? crate : 0) - hops - jumps;
    // Slowly over the edge, a look round, and then quickly.
    const reaches = during(t, 45.6, 47.6) * (1 - during(t, FALLS, FALLS + 0.8));
    const holds = during(t, FALLS, FALLS + 0.6) * (1 - during(t, 57, 57.4));
    const licks = during(t, 57.2, 57.6) * (1 - during(t, 58.4, 58.8));
    const bites = Math.max(0, ...BITES.map((at) => 1 - Math.abs(t - at + 0.1) / 0.36));
    const near = 1 + reaches * 0.34 - holds * 0.1 + licks * 0.55 + bites * 0.3;
    const pose = { near, far: near - 0.16, lean: 0.01 + reaches * 0.03, step: 0.05, sits: !isUp, up: true };
    if (!light) warm.somebody(g, x + 0.8, y - 0.2, s, allWarm(wool[3]), pose);
    somebody(g, x, y, s, wool[3], pose);
    if (t < FALLS - 0.9 || t > BITES[3]) return;
    // It tips over the end of the counter, and then it is in both arms.
    const [handX, handY] = handOf(s, near, pose);
    const hug: Spot = [x + handX - 1.6, y + handY + 1.4];
    const a = during(t, FALLS - 0.9, FALLS) ** 2 * 0.6;
    const [ox, oy] = [-6, LETTERS.y - BOARD];
    const standing: Spot = [placeOf(MISSING) + 6 + ox * Math.cos(a) - oy * Math.sin(a), BOARD + ox * Math.sin(a) + oy * Math.cos(a)];
    const falls = during(t, FALLS, FALLS + 0.5);
    theY(g, t, between(standing[0], hug[0], falls), between(standing[1], hug[1], falls), between(a, 0.24, falls));
    disc(g, x + handX, y + handY, 1.3, palm, 0.4);
  };
  /** All that is left of it, until it is swept away. */
  const crumbs = (g: Pen, t: number) => {
    if (t < FALLS || t > 57.2) return;
    const drops = 60 * Math.max(0, t - 56.4) ** 2;
    for (const [x, r] of [[69, 1.1], [77, 0.8]] as const) disc(g, x, Math.min(-4, BOARD - 0.8 + drops), r, c(DONE, 1, 0.96), 0.25);
  };

  /** In front of the counter, dark against the fire: somebody who has come for a word, and a dog that would take any letter. */
  const dim = (tint: Rgb) => mix(tint, pick([64, 58, 112], [16, 14, 40]), pick(0.24, 0.5));
  const customers = (g: Pen, t: number) => {
    const sees = during(t, FALLS + 0.3, FALLS + 1) * (1 - during(t, 54, 56));
    const who: Clothes = { coat: dim(ink.plum), legs: dim(ink.line), hair: dim([170, 172, 180]), skin: dim(ink.skin), skirt: true, hat: "bobble", hatInk: dim(ink.gold), scarf: dim(ink.gold) };
    const [x, y, s] = [-84, -1, 40];
    const breath = Math.sin((t / 60) * TAU * 6);
    const pose = { near: 0.62, far: 0.5 + sees * 0.7, lean: 0.004 + sees * 0.02 + breath * 0.003, step: 0.12 };
    if (!light) warm.somebody(g, x + 0.9, y - 0.3, s, allWarm(who), pose);
    somebody(g, x, y, s, who, pose);
    // The basket hangs on the hand.
    const [handX, handY] = handOf(s, pose.near, pose);
    at(g, x + handX + 0.8, y + handY, 0.86, () => {
      form(g, "M-2.6 8.4C-4 3-1 2.4 0 6C2 1.6 4.6 4 3.6 8.4Z", c(dim(ink.pine), 0.95, 0.8), 0.4);
      draw(g, "M-7 9C-6-3 6-3 7 9", 1.2, wood(1, dim(ink.wood)));
      form(g, "M-8 8L8 8L6.4 17L-6.4 17Z", wood(1, dim(ink.wood)), 0.6);
      draw(g, "M-7.4 11L7.4 11M-7 14L7 14M-3 8.4L-2.6 16.6M2.6 8.4L2.4 16.6", 0.5);
      if (!light) draw(g, "M8.2 8L6.6 17", 0.9, shine(WARM, 0.8));
      disc(g, 0, 0, 1.9, c(dim(ink.skin), 0.95, 0.9), 0.4);
    }, breath * 0.03);
    const wags = Math.sin((t / 60) * TAU * 90) * (0.16 + sees * 0.3);
    at(g, -55, -1, 1, () => {
      const coat = c(dim(pick([176, 128, 84], [190, 140, 98])), 0.96, 0.92);
      pool(g, -2, 0, 11, VIOLET, light ? 0.34 : 0.5, 1.8);
      at(g, -6, -1.6, 1, () => draw(g, "M0 0C-4-1-6-4-5.4-7", 1.8, coat), wags);
      const dog = "M-7 0C-9-6-4-9-.6-12.4L0-16.6C.4-19.4 4.6-20 6.2-17.4L10-15.6C10.4-13.6 8.6-13 5.4-13.2C5-10 5-5 5.2-1.2L7 0Z";
      if (!light) at(g, 0.8, -0.3, 1, () => form(g, dog, shine(WARM, 0.9), 0));
      form(g, dog, coat, 0.6);
      form(g, "M.6-18.4C-2.6-18-3-13.6-1-12.4C.6-13 1.8-15.4 2-17.6Z", c(dim(ink.bark), 0.95, 0.9), 0.5);
      disc(g, 9.6, -15.6, 0.9, c(ink.line, 0.95, 0.1), 0);
      disc(g, 5.2, -16.8, 0.6, c(ink.line, 0.95, 0.1), 0);
      draw(g, "M-.8-11.8L5-12", 1.3, c(ink.red, 0.95, 0.8));
      draw(g, "M1.4 0C1-3 1.4-5 2.4-7", 0.5);
    }, -sees * 0.05);
  };

  const OF_THE_WORD = ["M", "E", "R", "Y"].map((t) => {
    const row = ROWS.findIndex((_, r) => RAILS[0].rows[r].includes(t));
    return { t, x: RAILS[0].x + RAILS[0].rows[row].indexOf(t) * APART, y: ROWS[row], turns: ICING.at.filter((_, i) => WORD[i] === t) };
  });
  /** Whichever letter is having its icing, its cutter knows. That of the missing one glows a little while it is in the oven. */
  const cuttersOfTheWord = (g: Pen, t: number) => {
    for (const { t: l, x, y, turns } of OF_THE_WORD) {
      const waits = l === WORD[MISSING] ? 0.4 * during(t, BAKES.in, BAKES.in + 1) * (1 - during(t, BAKES.there, BAKES.there + 1)) : 0;
      const gold = Math.max(waits, ...turns.map((from) => during(t, from - 0.4, from + 0.2) * (1 - during(t, from + ICING.takes, from + ICING.takes + 1))));
      const since = t - Math.max(...turns.map((from) => (t >= from - 0.4 ? from - 0.4 : -100)));
      cutter(g, l, x, y, gold, since < 14 ? Math.sin(since * TAU * 0.9) * 0.3 * Math.exp(-since * 0.42) : 0);
    }
  };

  return {
    beside: {
      view: (g, from) => {
        wall(g, from);
        ground(g, from);
        cutters(g, from);
        if (from < -230) furtherOn(g, from);
        rack(g, -254, 4, 4);
        nextWord(g);
        oven(g);
        for (const x of [-176, 113]) if (x > from) lamp(g, x);
        pool(g, LONG.x + LONG.w / 2 - 6, -4, LONG.w / 2 + 8, VIOLET, light ? 0.4 : 0.5, 4);
        longCounter(g);
        sack(g, -206, -3, 1, "FLOUR");
        sack(g, 219, 1, 1.3, "SUGAR");
      },
      moves: (g, t, from) => {
        const flickers = Math.sin((t / 60) * TAU * 50) * 0.5 + Math.sin((t / 60) * TAU * 83) * 0.5;
        mouth(g, t);
        if (!light) (glow(g, HEARTH.x + 12, HEARTH.y - 4, 62 + flickers * 3, WARM, 0.2 + flickers * 0.03), pool(g, 168, -4, 60 + flickers * 4, WARM, 0.24 + flickers * 0.05, 5));
        cuttersOfTheWord(g, t);
        const [icingHand, rollingHand] = [ices(g, t), rolls(g, t)];
        longCounter(g);
        slate(g, t);
        jars(g);
        rollingHand();
        word(g, t);
        crumbs(g, t);
        icingHand();
        bakes(g, t);
        const hot = during(t, BAKES.out, BAKES.out + 1) * (1 - during(t, 43, 47));
        const [hotX, hotY] = onTheWay(t, [[BAKES.out, HEARTH.x, HEARTH.y], [34.4, 169, -42], [35.8, 107, -48], [37.3, placeOf(MISSING), -48], [BAKES.there, placeOf(MISSING), BOARD]]);
        if (hot > 0) steam(g, hotX, hotY - 17, 18, t, 20, 1, 0.4 * hot);
        child(g, t);
        customers(g, t);
        if (from < -330) steam(g, -424, -56, 18, t, 10, 1, 0.3);
        cord(g, [-228, -110], [RAILS[0].x - 11, ROWS[0] - 1], 7, light ? null : t);
      },
    },
  };
};
