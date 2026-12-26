import type { MakeOwnPage } from "../../costume";
import { folk, handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix, paints } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

type Point = readonly [number, number];
/** What can be written with a light in one go: corners, or four numbers for a bend that ends in the last two of six. */
const SHAPES = {
  two: [[-10, -29], [-10, -43, 11, -43, 11, -29], [11, -19, -4, -12, -11, 0], [12, 0]],
  nought: [[1, -40], [-15, -40, -15, 0, 0, 0], [15, 0, 15, -40, -1, -40]],
  seven: [[-11, -40], [11, -40], [4, -26, -2, -12, -3, 0]],
  heart: [[0, -2], [-30, -22, -14, -42, 0, -28], [14, -42, 30, -22, 0, -2]],
  star: [[-12, -2], [0, -40], [12, -2], [-17, -26], [17, -26], [-12, -2]],
  fish: [[16, -30], [2, -44, -14, -36, -16, -20], [-14, -4, 2, 4, 16, -12]],
  curl: [[2, -20], [2, -28, -9, -26, -9, -18], [-9, -6, 12, -6, 12, -20], [12, -40, -18, -40, -18, -16]],
} as const;
const STEPS = 14;
const traced = (shape: readonly (readonly number[])[]): Point[] => {
  const out: Point[] = [[shape[0][0], shape[0][1]]];
  for (const part of shape.slice(1)) {
    const [x0, y0] = out[out.length - 1];
    const [a, b, c, d, x, y] = part.length === 6 ? part : [x0 + (part[0] - x0) / 3, y0 + (part[1] - y0) / 3, x0 + ((part[0] - x0) * 2) / 3, y0 + ((part[1] - y0) * 2) / 3, part[0], part[1]];
    for (let i = 1; i <= STEPS; i++) {
      const u = i / STEPS;
      const v = 1 - u;
      out.push([v ** 3 * x0 + 3 * v * v * u * a + 3 * v * u * u * c + u ** 3 * x, v ** 3 * y0 + 3 * v * v * u * b + 3 * v * u * u * d + u ** 3 * y]);
    }
  }
  return out;
};
const GROUND = -4;
/** Where the writing stands: over their heads. */
const LINE = -36;
/** Who writes what, and who does as they like. */
const YEAR = [{ x: -22, shape: traced(SHAPES.two) }, { x: 24, shape: traced(SHAPES.nought) }, { x: 70, shape: traced(SHAPES.two) }, { x: 116, shape: traced(SHAPES.seven) }] as const;
/** The four of them: how tall, how far from under their number, and what they stand on. */
const FOUR = [{ tall: 17, aside: 5, box: 7 }, { tall: 26, aside: -4, box: 0 }, { tall: 20, aside: 7, box: 0 }, { tall: 23, aside: -6, box: 0 }] as const;
const FREE = [{ x: -112, shape: traced(SHAPES.heart) }, { x: -178, shape: traced(SHAPES.star) }, { x: -306, shape: traced(SHAPES.curl) }, { x: -540, shape: traced(SHAPES.fish) }] as const;
/** How long the sticks are: the light is at their end, and one slides one's hand along them to reach high or low. */
const STICK = 50;
/** The top of the wall, on which sparks bounce. */
const WALL = -35.4;
/** What hangs on the line, and where: it is New Year, and nobody has taken it in. */
const WASHING = [[-392, "sheet", 4], [-300, "shirt", 1], [-214, "sheet", 2], [-192, "shirt", 0], [-151, "trousers", 5], [-136, "socks", 1], [-92, "shirt", 3], [-55, "shirt", 1], [-41, "trousers", 2], [-6, "socks", 0], [6, "shirt", 4], [47, "sheet", 2], [70, "socks", 3], [91, "shirt", 5], [106, "trousers", 2], [134, "shirt", 3], [166, "socks", 1], [186, "shirt", 0]] as const;
const POSTS = [-430, -238, -70, 144, 300] as const;
/** The minute begins when they begin. */
const STARTS = 1.6;
/** Seconds: the first try, the photograph of it, the second one, and its photograph. */
const DAY = { first: 2, flash: 9.2, print: 11, taken: 18, second: 22, again: 30, falls: 46, turns: 12.4, home: 55.4 };
/** How long one of them writes, and how much later the next one begins. */
const TAKES = { one: 4.2, later: 0.7 };

/** TIL: who writes with light writes for the others, and they stand on the other side. The first photograph shows it. */
export const lightWriting: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, somebody, pool, window, guests, sparkler, PAPER, strewn, catAsleep } = midnight(look);
  const { form, draw, disc, plate, at } = pens;
  const wood = (k = 1) => c(ink.wood, 0.92 * k, 0.6 * k);
  const FIRE: Rgb = light ? [222, 146, 36] : [255, 206, 120];
  /** What it is when it has just been written, and what it cools down to. */
  const [HOT, COOL]: readonly Rgb[] = light ? [[255, 214, 110], [214, 116, 40]] : [[255, 255, 246], [255, 158, 72]];
  const KIDS = [guests[3], guests[5], guests[2], guests[7]] as const;
  const maker = { coat: ink.slate, legs: ink.black, hair: [120, 74, 44] as Rgb, hat: "cap", hatInk: ink.plum, scarf: ink.rose } as const;

  /** Somebody who is nothing but light on an edge. */
  const lit = folk(paints(look, FIRE), { line: FIRE, skin: FIRE, glass: FIRE }).somebody;
  /** What has been written so far, up to `u`, and how much of it is still there. `way` -1 is written for whoever writes. */
  const written = (g: Pen, shape: readonly Point[], x: number, y: number, way: number, u: number, k: number, drop = 0, s = 1, since = 9) => {
    if (u <= 0 || k <= 0.01) return;
    const n = Math.max(1, Math.round((shape.length - 1) * u));
    const line = (from: number, to: number) => shape.slice(from, to + 1).map(([a, b], i) => `${i ? "L" : "M"}${(x + a * way * s).toFixed(1)} ${(y + b * s).toFixed(1)}`).join("");
    if (drop <= 0) {
      const d = line(0, n);
      if (!light) draw(g, d, 9 * s, shine(COOL, 0.12 * k)), draw(g, d, 5.4 * s, shine(COOL, 0.24 * k));
      // White where the light is now, gold where it was, and orange where it has been for a while.
      const parts = s < 0.5 ? 1 : 9;
      for (const core of [false, true]) for (let i = 0; i < parts; i++) {
        const [from, to] = [Math.round((n * i) / parts), Math.round((n * (i + 1)) / parts)];
        if (to <= from) continue;
        const age = since - TAKES.one * (to / (shape.length - 1));
        const heat = Math.exp(-Math.max(0, age) / 1.5);
        if (!core) draw(g, line(from, to), (light ? 2.8 : 2.4) * s, shine(mix(COOL, HOT, heat), k));
        else draw(g, line(from, to), 1.1 * s, shine(mix(light ? [255, 206, 130] : [255, 226, 168], light ? [255, 250, 220] : HOT, heat), k));
      }
    }
    // It ends as sparks that rain down.
    if (drop > 0) shape.forEach(([a, b], i) => {
      const late = ((i * 7) % 11) / 11;
      const v = Math.max(0, drop - late * 0.4) / 0.6;
      if (v >= 1) return;
      const fall = v * v * 44;
      disc(g, x + a * way * s + Math.sin(i * 3 + v * 5) * 2 * v, Math.min(GROUND, y + b * s + fall), 1.5 * (1 - v * 0.6), shine(v < 0.2 ? FIRE : mix(FIRE, [236, 110, 60], v), (1 - v) ** 0.6), 0);
    });
  };
  /** From the light at its tip through the hand, and as far behind it as the rest of it is long. */
  const stick = (g: Pen, [hx, hy]: Point, [tx, ty]: Point, long: number) => {
    const reach = Math.hypot(hx - tx, hy - ty) || 1;
    const [ux, uy] = [(hx - tx) / reach, (hy - ty) / reach];
    const all = Math.min(Math.max(long, reach + 2), uy > 0.01 ? (GROUND + 1 - ty) / uy : long);
    draw(g, `M${tx.toFixed(1)} ${ty.toFixed(1)}L${(tx + ux * all).toFixed(1)} ${(ty + uy * all).toFixed(1)}`, 1, c(ink.wood, 1, 0.85));
    disc(g, hx, hy, 1, c(ink.skin, 0.95, 0.86), 0.3);
  };
  /** The backs of the houses, where nobody has painted anything, and the wall round the yard. */
  const yard = (g: Pen, from: number) => {
    const q = seeded(31);
    for (let x = -890, i = 0; x < RIGHT; i++) {
      const [w, h, flat] = [34 + q() * 26, 56 + q() * 17, i % 3 === 1];
      if (x + w > from) {
        const tint = pick(mix([ink.stone, ink.slate, ink.plum][i % 3], ink.cream, 0.35), mix(ink.night, ink.plum, 0.2 + (i % 3) * 0.16));
        form(g, flat ? `M${x} 0L${x} ${-h}L${x + w} ${-h}L${x + w} 0Z` : `M${x} 0L${x} ${-h}L${x + w * 0.5} ${-h - 9}L${x + w} ${-h}L${x + w} 0Z`, c(tint, 0.5, 0.36), 0.4);
        plate(g, x + w * (flat ? 0.2 : 0.7), -h - (flat ? 7 : 11), 4.6, 9, 0.3, c(mix(tint, ink.brick, 0.4), 0.5, 0.34), 0.35);
        draw(g, `M${x + 2.4} ${-h + 1}l0 60`, 0.9, c(ink.iron, 0.4, 0.22));
        for (let y = -h + 8; y < -42; y += 13) for (let v = x + 8; v < x + w - 7; v += 12) if ((v * 3 + y) % 7 < 4) box(g, v, y, 4.4, 6.4, light ? c([168, 198, 224], 0.7) : "rgb(26,32,72)");
      }
      x += w;
    }
    // Hardly anybody is at home, and those who are look out.
    for (const [x, y] of [[-51, -60], [135, -62], [-146, -58], [-262, -58], [-448, -54]] as const) if (x > from) {
      window(g, x, y, 6, 8.4, pick(0.1, 0.8));
      draw(g, `M${x + 3} ${y}l0 8.4`, 0.5, c(ink.cream, 0.9, 0.3));
      disc(g, x + 4.4, y + 5.2, 1.3, c(ink.night, 0.8, 0.9), 0);
      box(g, x + 2.9, y + 6, 3, 2.4, c(ink.night, 0.8, 0.9));
    }
    for (const x of POSTS) if (x > from) {
      draw(g, `M${x} -34L${x} -100M${x - 5} -98l10 0`, 1.8, wood(0.9));
      draw(g, `M${x - 3.6} -98l3.6 6l3.6-6`, 0.8, wood(0.9));
    }
    const tint = mix(ink.brick, ink.plum, pick(0.4, 0.6));
    box(g, from, -33, RIGHT - from, 30, c(tint, 0.6, 0.36));
    for (let y = -31, row = 0; y < -6; y += 5, row++) for (let x = -890 + (row % 2) * 5; x < RIGHT; x += 10) if (x > from && (x * 7 + y * 3 + 9000) % 11 < 4) plate(g, x, y, 9.2, 4.2, 0.3, shine([255, 226, 200], light ? 0.14 : 0.05), 0);
    box(g, from, WALL, RIGHT - from, 3, c(ink.stone, 0.86, 0.5));
    draw(g, `M${from} ${WALL}L${RIGHT} ${WALL}`, 0.5);
    box(g, from, GROUND, RIGHT - from, 8, c(mix(ink.stone, ink.slate, 0.4), 0.8, 0.4));
    draw(g, `M${from} ${GROUND}L${RIGHT} ${GROUND}`, 0.5);
    strewn(g, Math.max(from, -300), 200, () => GROUND + 1, 14, 8);
    if (from > -330) return;
    // What stands about in a yard all year: a shed, barrels for the rain, and a tree that is bare now.
    form(g, `M-676 ${GROUND}L-676 -40L-640 -50L-606 -40L-606 ${GROUND}Z`, wood(0.7), 0.5);
    for (let x = -668; x < -608; x += 8) draw(g, `M${x} ${GROUND}l0-36`, 0.4, shine([40, 24, 30], 0.4));
    plate(g, -652, -32, 20, 28, 0.4, wood(0.5), 0.5);
    for (const [x, h] of [[-440, 24], [-458, 18]] as const) {
      plate(g, x, GROUND - h, 16, h, 2, c(ink.slate, 0.8, 0.5), 0.5);
      for (const v of [0.25, 0.7]) draw(g, `M${x} ${GROUND - h * v}l16 0`, 0.8, c(ink.iron, 0.8, 0.6));
    }
    draw(g, `M-780 ${GROUND}C-778-30-784-40-776-56M-780-34C-790-46-800-50-806-66M-778-44C-768-54-760-58-756-74M-776-56C-778-68-784-74-786-86M-776-56C-770-66-770-76-768-84`, 2.2, wood(0.6));
  };
  /** A camera from the days when a picture still had to be waited for. */
  const camera = (g: Pen, x: number) => {
    draw(g, `M${x} -21L${x - 8} ${GROUND + 1}M${x} -21L${x + 7} ${GROUND + 1}M${x} -21L${x - 1} ${GROUND + 1}`, 1.7, wood(1));
    plate(g, x - 7, -33, 15, 12, 1, wood(1.1), 0.5);
    form(g, `M${x - 7}-31.4L${x - 13}-33L${x - 13}-21L${x - 7}-22.6Z`, c(ink.black, 0.94, 0.9), 0.5);
    plate(g, x - 16, -30.6, 4, 7, 0.6, c(ink.gold, 0.95, 0.8), 0.4);
    draw(g, `M${x + 2} -33L${x + 2} -40`, 1, c(ink.iron, 0.9, 0.8));
    form(g, `M${x - 4}-40L${x + 8}-40L${x + 6}-45L${x - 2}-45Z`, c(ink.stone, 0.95, 0.8), 0.45);
  };

  /** Something that hangs on the line, with the light of the writing on it from below. */
  const hung = (g: Pen, x: number, y: number, what: string, tint: Rgb, turn: number, warm: number) => at(g, x, y, 1, () => {
    const colour = c(mix(tint, FIRE, light ? 0 : warm * 0.5), 0.86, 0.36 + warm * 0.3);
    if (what === "sheet") form(g, "M-9 0L9 0L8.6 11.4Q4 10 0 11.4Q-4 12.8-8.8 11Z", colour, 0.4);
    if (what === "shirt") form(g, "M-3.4 0Q0 1.6 3.4 0L7.4 3.4L5.4 5.6L3.8 4.4L4 11L-4 11L-3.8 4.4L-5.4 5.6L-7.4 3.4Z", colour, 0.4);
    if (what === "trousers") form(g, "M-3.6 0L3.6 0L4.4 12L1 12L0 4L-1 12L-4.4 12Z", colour, 0.4);
    if (what === "socks") for (const v of [-3, 2]) form(g, `M${v - 1.1} 0L${v + 1.1} 0L${v + 1.1} 4.4L${v + 3} 6Q${v + 2.6} 7.6 ${v + 1} 7.2L${v - 1.1} 6Z`, colour, 0.35);
    draw(g, "M-2.6-.6l0 1.6M2.6-.6l0 1.6", 0.8, wood(1.1));
  }, turn);
  /** A light that crosses the sky over the yard and draws its tail behind it: nothing here bursts, everything writes. By day the tail is smoke. */
  const comet = (g: Pen, [x1, x2]: readonly [number, number], high: number, u: number, tint: Rgb) => {
    if (u <= 0 || u >= 1) return;
    const on = (v: number) => [x1 + (x2 - x1) * v, -76 - high * 4 * v * (1 - v)] as const;
    const head = Math.min(1, u * pick(2, 1.35));
    const long = pick(1, 0.5);
    const fades = smooth((1 - u) * 3);
    for (let i = 0; i < 12; i++) {
      const [a, b] = [head - long * (1 - i / 12), head - long * (1 - (i + 1) / 12)];
      if (b <= 0) continue;
      const [[ax, ay], [bx, by]] = [on(Math.max(0, a)), on(b)];
      draw(g, `M${ax} ${ay}L${bx} ${by}`, pick(1, 0.4 + (i / 12) * 1.2), shine(mix(tint, [255, 255, 255], pick(0.2, (i / 12) ** 3 * 0.7)), fades * pick(0.7, (i / 12) ** 1.6 * 0.9)));
    }
    if (light || head >= 1) return;
    const [hx, hy] = on(head);
    glow(g, hx, hy, 13, tint, 0.6 * fades);
    disc(g, hx, hy, 1.2, shine([255, 255, 255], fades), 0);
  };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, ink.night, ink.plum, -30, pick(1, 1.5));
        stars(g, from, RIGHT, -84);
        yard(g, from);
        // A bucket for the ones that have burnt down, and a candle where new ones are lit.
        plate(g, 137, GROUND - 12, 14, 12, 0.8, wood(0.9), 0.5);
        if (!light) glow(g, 141, GROUND - 17, 13, ink.lamp, 0.6);
        plate(g, 139.6, GROUND - 16, 2.8, 4, 0.3, c(ink.cream, 1, 0.95), 0.3);
        form(g, `M141 ${GROUND - 20.6}q2 2.8 0 4.4q-2-1.6 0-4.4Z`, light ? "rgb(242,150,50)" : "rgb(255,240,196)", 0);
        form(g, `M-60 ${GROUND - 11}L-46 ${GROUND - 11}L-48 ${GROUND}L-58 ${GROUND}Z`, c(ink.iron, 0.9, 0.7), 0.5);
        for (const v of [-57, -54, -50]) draw(g, `M${v} ${GROUND - 10}l${(v + 53) * 0.7} -8`, 0.6, c(ink.stone, 0.9, 0.7));
      },
      moves: (g, sinceOpened, from) => {
        const t = (sinceOpened + STARTS) % 60;
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const flash = Math.max(1 - Math.abs(t - DAY.flash) / 0.3, 1 - Math.abs(t - DAY.again) / 0.3, 0);

        // ── The year, twice ──
        const last = t >= DAY.second - 1;
        const starts = last ? DAY.second : DAY.first;
        const way = last ? 1 : -1;
        const gone = last ? (t - DAY.falls) / 3 : (t - DAY.flash - 1) / 2.4;
        const flatOf = (i: number) => Math.min(1, Math.max(0, (t - starts - i * TAKES.later) / TAKES.one));
        /** How much light there is over each of them. */
        const over = YEAR.map((_, i) => flatOf(i) * (1 - Math.min(1, Math.max(0, gone))));
        const warmAt = (x: number) => Math.min(1, YEAR.reduce((sum, one, i) => sum + over[i] * Math.exp(-(((x - one.x) / 34) ** 2)), 0));

        for (const [i, [when, x1, x2, high]] of ([[11.6, -60, 40, 20], [15.4, 120, 10, 24], [18.6, -150, -40, 18], [49.4, -30, 80, 25], [52.2, 150, 40, 19], [55, -90, 20, 23]] as const).entries()) comet(g, [x1, x2], high, (t - when) / 3.6, PAPER[[1, 2, 3, 0][i % 4]]);
        for (const [i, x] of POSTS.slice(1).entries()) {
          const before = POSTS[i];
          if (x > from) draw(g, `M${before} -98Q${(before + x) / 2} -93 ${x} -98`, 0.5, c(ink.line, 0.8, 0.5));
        }
        for (const [x, what, tint] of WASHING) if (x > from) {
          const next = POSTS.findIndex((post) => post > x);
          const u = (x - POSTS[next - 1]) / (POSTS[next] - POSTS[next - 1]);
          hung(g, x, -98 + 10 * u * (1 - u), what, PAPER[tint], beat(9, x * 0.05) * 0.07 + beat(14, x) * 0.02, warmAt(x));
        }
        if (from < -78) catAsleep(g, -82, WALL, 0.72, pick<Rgb>([92, 88, 112], [84, 82, 128]), t);

        YEAR.forEach(({ x, shape }, i) => {
          const flat = flatOf(i);
          const share = 0.5 * smooth(0.5 + (t - starts - i * TAKES.later - 2) / 4.4) * (flat > 0 ? 1 : 0) + 0.5 * flat;
          // They look at what they write, then at the photograph, and at the end they turn back, one after another.
          const turned = smooth((t - DAY.turns - i * 0.25) / 0.5) * (1 - smooth((t - DAY.home - i * 0.8) / 0.6));
          const side = turned > 0.5 ? 1 : -1;
          // First the hand goes up to where the number begins, and only then there is light on the way.
          const lifts = smooth((t - starts - i * TAKES.later + 0.75) / 0.65);
          const writes = gone <= 0 && lifts > 0 && t < starts + 12 ? lifts * (1 - smooth((flat - 0.96) * 25)) : 0;
          const tip = shape[Math.round((shape.length - 1) * share)];
          const cheers = smooth((t - DAY.again - 1 - i * 0.2) / 0.5) * (1 - smooth((t - DAY.falls - 2 - i * 0.2) / 0.8));
          const wonders = smooth((t - DAY.print - 1.4) / 0.5) * (1 - smooth((t - DAY.second + 2.4) / 0.6));
          const { tall, aside, box: stool } = FOUR[i];
          // Everybody takes it in their own way: one hops on the crate, one scratches their head, one has to sit down, one laughs until it hurts.
          const sits = i === 2 && wonders > 0.5;
          const laughs = i === 3 ? wonders * (0.03 + 0.02 * beat(80)) : 0;
          const hops = i === 0 ? Math.max(wonders * 0.6, cheers) * Math.abs(beat(36)) * 4 : i === 2 ? cheers * Math.abs(beat(28)) * 2 : 0;
          const near = [1.2, 1.4, 1.3, 1.1][i] + writes * ([0.55, 0.3, 0.42, 0.6][i] + 0.06 * beat(50, i)) + cheers * (0.4 + [0.24, 0.12, 0.3, 0.08][i] * beat([64, 30, 50, 22][i], i * 2)) * (1 - writes);
          const pose: Pose = { near, sits, lean: laughs + 0.012 * beat(8, i * 2) - cheers * (i === 3 ? 0.03 : 0), far: 0.2 + wonders * [0.9, 1.6 + 0.08 * beat(70), 0.3, 0.6][i] + cheers * ([1.6, 0.5, 1.3, 1.5][i] - 0.2 * beat(64, i * 2)), step: 0.12 + cheers * 0.28 * Math.max(0, beat(64, i)) };
          const [kx, ky] = [x + aside * side, GROUND + 1 - stool - hops];
          const [ox, oy] = handOf(side * tall, near, pose);
          const hand = [kx + ox, ky + oy] as const;
          // At rest a stick stands beside whoever has it, and its light is between two numbers and not in one.
          const rest: Point = [x + (turned * 2 - 1) * 22 + cheers * beat([64, 30, 50, 22][i], i * 2) * 3, -51 - cheers * 3];
          const [tx, ty] = [rest[0] + (x + tip[0] * way - rest[0]) * writes, rest[1] + (LINE + tip[1] - rest[1]) * writes];
          if (!light && over[i] > 0.02) {
            pool(g, x, GROUND + 1, 30, FIRE, 0.6 * over[i], 5);
            glow(g, x, LINE - 18, 44, COOL, 0.15 * over[i]);
            // The bricks under it are warm.
            pool(g, x, WALL + 3, 32, COOL, 0.46 * over[i], 22);
            draw(g, `M${x - 20} ${WALL}L${x + 20} ${WALL}`, 1, shine(FIRE, 0.5 * over[i]));
          }
          written(g, shape, x, LINE, way, share, 1, Math.max(0, gone), 1, t - starts - i * TAKES.later);
          // A few sparks drop on the wall and jump once more.
          if (flat > 0 && gone <= 0) for (let k = 0; k < 9; k++) {
            const born = 0.06 + k * 0.105;
            const age = t - starts - i * TAKES.later - born * TAKES.one;
            if (age < 0 || age > 2) continue;
            const [bx, by] = shape[Math.round((shape.length - 1) * born)];
            const [high, sideways] = [WALL - LINE - by, ((k * 7) % 5) - 2];
            const lands = Math.sqrt(high / 34);
            const after = age - lands;
            const up = after < 0 ? high - 34 * age * age : Math.max(0, 11 * after - 24 * after * after);
            disc(g, x + bx * way + sideways * (after < 0 ? 0.3 * age : 0.3 * lands + after * 3), WALL - up - 0.4, 0.7, shine(mix(HOT, COOL, Math.min(1, age)), smooth((2 - age) * 1.4) * (after > 0.46 ? 0.5 : 1)), 0);
          }
          const looks = side * tall;
          if (stool) {
            plate(g, kx - 7, GROUND + 1 - stool, 14, stool, 0.5, wood(0.95), 0.45);
            draw(g, `M${kx - 6} ${GROUND + 1 - stool * 0.5}l12 0`, 0.5, shine([40, 24, 30], 0.4));
          }
          if (!light && over[i] > 0.05) {
            // What they write lies on their heads and shoulders.
            const clothes: Clothes = { ...KIDS[i], coat: FIRE, legs: FIRE, hair: FIRE, skin: FIRE, hatInk: FIRE, scarf: undefined };
            g.globalAlpha = 0.85 * over[i];
            lit(g, kx + side * 0.3, ky - 0.9, looks, clothes, pose);
            g.globalAlpha = 1;
          }
          somebody(g, kx, ky, looks, KIDS[i], pose);
          stick(g, hand, [tx, ty], STICK);
          sparkler(g, tx, ty, 2.4 + 3.2 * writes, t + i, 0.7 + 0.3 * writes);
        });

        // ── Further back in the yard nobody has to be read ──
        for (const [i, { x, shape }] of FREE.entries()) {
          if (x < from) break;
          const own = (t + i * 7.3) % 15;
          const share = Math.min(1, own / 5);
          const falls = Math.max(0, (own - 10) / 3);
          const holds = 1 - Math.min(1, falls);
          if (!light && falls < 1) {
            pool(g, x, GROUND + 1, 28, FIRE, 0.4 * share * holds, 5);
            pool(g, x, WALL + 3, 30, COOL, 0.34 * share * holds, 20);
          }
          g.globalAlpha = 0.8;
          written(g, shape, x, LINE - 1, 1, share, 1, falls, 0.86, own * 0.84);
          g.globalAlpha = 1;
          const writes = own > 14.2 ? smooth((own - 14.2) / 0.6) : 1 - smooth((share - 0.96) * 25);
          const [side, near] = [i % 2 ? 1 : -1, 1.3 + 0.45 * writes];
          const tip = shape[own > 14.2 ? 0 : Math.round((shape.length - 1) * share)];
          const hand = [x + handOf(side * 22, near)[0], GROUND + 1 + handOf(22, near)[1]] as const;
          const rest = [x + side * 19, -48] as const;
          const [tx, ty] = [rest[0] + (x + tip[0] * 0.86 - rest[0]) * writes, rest[1] + (LINE - 1 + tip[1] * 0.86 - rest[1]) * writes];
          somebody(g, x, GROUND + 1, side * 22, guests[[0, 6, 1, 5][i]], { near, far: 0.3 });
          stick(g, hand, [tx, ty], STICK * 0.92);
          sparkler(g, tx, ty, 2.4 + 2.4 * writes, t + i * 3, 0.7 + 0.3 * writes);
        }

        // ── Whoever takes the photograph, and what is to be seen on it ──
        const shows = Math.max(smooth((t - DAY.print) / 0.9) * (1 - smooth((t - DAY.taken) / 0.8)), smooth((t - DAY.again - 2.2) / 0.9) * (1 - smooth((t - 53) / 1)));
        const mirrored = t < DAY.second ? -1 : 1;
        const beside = 200 - 13 * shows;
        const laughs = shows * Math.max(0, beat(80)) * 0.8;
        if (flash > 0) {
          glow(g, 184, -45, 130, [255, 255, 255], 0.95 * flash);
          box(g, from, -126, RIGHT - from, 132, shine([255, 255, 255], (light ? 0.3 : 0.12) * flash));
        }
        camera(g, 178);
        const near = 1.1 + shows * 0.87;
        const holder = () => somebody(g, beside, GROUND + 1 - laughs * 0.6, -28, maker, { near, far: shows * 1.62, step: shows > 0.02 && shows < 0.98 ? beat(60) * 0.6 : 0.1 });
        if (shows <= 0.02) holder();
        else {
          // It is held by its lower edge, and hangs a little to one side.
          const [hx, hy] = [beside + handOf(-28, near)[0], GROUND + 1 - laughs * 0.6 + handOf(28, near)[1]];
          const [w, h] = [52, 26];
          at(g, hx - 2, hy + 2.6 - (h / 2) * shows, 1, () => {
            g.globalAlpha = Math.min(1, shows * 3);
            g.scale(0.4 + 0.6 * shows, shows);
            if (!light) glow(g, 0, 0, 36, ink.cream, 0.2);
            plate(g, -w / 2, -h / 2, w, h, 1, light ? "rgb(255,253,247)" : "rgb(246,240,226)", 0.55);
            box(g, -w / 2 + 2.2, -h / 2 + 2.2, w - 4.4, h - 6.4, light ? "rgb(70,78,120)" : "rgb(26,30,62)");
            YEAR.forEach(({ shape }, i) => written(g, shape, (i - 1.5) * 11.2, 5.4, mirrored, 1, 1, 0, 0.34));
            g.globalAlpha = 1;
          }, -3 / 360);
          holder();
        }
      },
    },
  };
};
