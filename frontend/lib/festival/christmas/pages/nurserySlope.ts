import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The hill falls from right to left: how high its snow is at x. Those who come down keep to the near side of it, those who go up to the far side. */
const hill = (x: number) => -5 - 58 * smooth((x + 70) / 250) - Math.sin(x * 0.045) * 1.6 * smooth((x + 60) / 90);
const NEAR = 13;
/** The rise with the village on it, far behind. */
const rise = (x: number) => -20 - Math.sin(x * 0.012 + 2) * 12;
/** A low bank in front of it, for those who are still at their first lesson. */
const bank = (x: number) => 3 - 13 * smooth((x - 26) / 120) - Math.sin(x * 0.06) * 0.7;
const slope = (x: number) => Math.atan2(hill(x + 2) - hill(x - 2), 4);
/** The rope with handles that takes everyone back up, between two wheels. */
const ROPE = { from: -46, to: 176, high: 16, every: 37 };
/** Ways down: they come over the top from the right, and are out of sight behind the snow fort. Three share the lane and keep their distance; the fourth needs twice as long and keeps to its far side. */
const TOP = 238;
const FORT = { x: -204, w: 66 };
const RUNS = [
  { takes: 15, starts: 0, who: 0, on: "sledge" },
  { takes: 15, starts: 5, who: 6, on: "tyre" },
  { takes: 15, starts: 10, who: 3, on: "skis" },
  { takes: 30, starts: 12, who: 1, on: "falls" },
] as const;
/** Lanterns on sticks along the way down, on its near side. */
const LANTERNS = [150, 112, 74, 36, -2, -38] as const;
const SNOWMAN = -112;
/** The teacher, and three who do what they are shown, each a little later. */
const LESSON = { at: 118, pupils: [142, 162, 180], every: 7.5 };

/** TIL: the nursery slope. Everybody here has just learned one thing, and most of them by falling over. */
export const nurserySlope: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, pool, wool, fir, white, window, snowOn, snowfield, land, flakes, cord, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at } = pens;
  const wood = (k: number) => c(ink.wood, k, k * 0.72);

  /** One mountain: its ridge comes down in steps to both sides, and its right side has the light. */
  const mountain = (g: Pen, x: number, foot: number, h: number, w: number, seed: number, rock: Rgb, snow: string, k: number) => {
    const q = seeded(seed);
    const [left, right]: [number, number][][] = [[], []];
    for (const [side, way] of [[left, -1], [right, 1]] as const) for (let u = 0.16 + q() * 0.08; u < 1; u += 0.12 + q() * 0.1) side.push([x + way * w * u, foot - h * (1 - u) ** 1.25 - (q() - 0.3) * h * 0.09]);
    const path = (points: readonly (readonly [number, number])[]) => points.map(([px, py]) => `L${px.toFixed(1)} ${py.toFixed(1)}`).join("");
    form(g, `M${x} ${foot - h}${path(right)}L${x + w} ${foot}L${x - w} ${foot}${path([...left].reverse())}Z`, c(rock, k, k * 0.62), 0);
    // Snow lies on what looks to the light, down to where the rock comes through.
    const teeth: [number, number][] = [];
    for (let i = 11; i >= 0; i--) teeth.push([x + w * (i / 11) * 0.62 - w * 0.07 * (1 - i / 11), foot - h * (1 - (i / 11) * 0.62) ** 1.25 + (i % 2 ? 0.21 + q() * 0.1 : 0.07 + q() * 0.05) * h]);
    form(g, `M${x} ${foot - h}${path(right.filter(([px]) => px < x + w * 0.62))}${path(teeth)}Z`, snow, 0);
    // On the other side only in the gullies, and there it is blue.
    for (const [u, long] of [[0.1, 0.34], [0.2, 0.26], [0.31, 0.3], [0.44, 0.2]] as const) {
      const [a, b] = [x - w * u, foot - h * (1 - u) ** 1.25];
      form(g, `M${a} ${b}L${a + w * 0.045} ${b - h * 0.03}L${a + w * 0.03} ${b + h * long * 0.5}L${a + w * 0.07} ${b + h * long}L${a - w * 0.01} ${b + h * long * 0.56}Z`, light ? "rgba(255,255,255,.7)" : shine(ink.shade, 0.24), 0);
    }
  };
  const peaks = (g: Pen, from: number) => {
    const pale = light ? "rgba(255,255,255,.8)" : shine(ink.shade, 0.3);
    for (const [x, h, w, seed] of [[214, 52, 90, 3], [128, 40, 80, 8], [40, 47, 84, 5], [-196, 44, 84, 12], [-290, 60, 100, 9], [-404, 46, 90, 4], [-520, 64, 104, 7], [-650, 50, 96, 2], [-780, 60, 100, 11]] as const) if (x + w > from) mountain(g, x, -22, h, w, seed, ink.dusk, pale, 0.42);
    // One stands over all the others, and the last of the sun is on it.
    if (!light) glow(g, -66, -96, 70, [255, 150, 130], 0.2);
    mountain(g, -72, -20, 84, 104, 21, mix(ink.dusk, ink.plum, 0.3), light ? "rgba(255,252,250,.96)" : "rgba(250,176,160,.74)", 0.56);
    mist(g, from, RIGHT, -70, -18, pick([232, 238, 250], [62, 66, 114]), pick(0.75, 0.62));
  };
  /** The hut at the top where one gets warm again. */
  const hut = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    box(g, 13, -40, 7, 18, c(ink.stone, 0.9, 0.6));
    snowOn(g, "M12.4-40L20.6-40", 2);
    plate(g, -22, -18, 44, 20, 0.6, wood(0.95), 0.6);
    for (let v = -14; v < 0; v += 4) draw(g, `M-22 ${v}L22 ${v}`, 0.45, shine(ink.bark, 0.6));
    form(g, "M-30-16L0-37L30-16Z", wood(0.84), 0.6);
    snowOn(g, "M-29-16.6L0-37L29-16.6", 5);
    window(g, -16, -13, 9, 7.6);
    window(g, 7, -13, 9, 7.6);
    disc(g, 0, -25, 3, light ? "rgb(255,232,180)" : "rgb(255,212,134)", 0.5);
    plate(g, -4, -12, 8, 14, 0.8, c(ink.red, 0.92, 0.7), 0.5);
    for (const v of [-11.5, 11.5]) draw(g, `M${v - 5.4}-4.6l10.8 0`, 1.8, c(ink.pine, 0.94, 0.8));
  });
  const snowman = (g: Pen, x: number, s: number, tint: Rgb) => at(g, x, hill(x) + 1, s, () => {
    disc(g, 0, -5, 6.6, white, 0.45, 5.8);
    disc(g, 0, -13, 4.8, white, 0.45);
    disc(g, 0, -19.6, 3.6, white, 0.45);
    draw(g, "M4-14L10-18.6M9-18l3-.2M8.6-17.4l.6-3M-4-14L-10-11", 0.9, c(ink.bark, 0.95, 0.8));
    form(g, "M.8-19.6L6-18.8L.8-18Z", c([236, 128, 48], 0.96, 0.9), 0.25);
    for (const [a, b] of [[0.2, -21], [2.2, -20.8], [0.4, -14.4], [0.4, -11.4]]) disc(g, a, b, 0.55, "rgb(40,36,50)", 0);
    draw(g, "M-3.4-16.8L3.4-16.6", 2.2, c(tint, 0.95, 0.86));
    draw(g, "M-2-16.4L-4-11", 1.8, c(tint, 0.95, 0.86));
  });
  const hat = (g: Pen, x: number, s: number, up = 0, turn = 0) => at(g, x, hill(x) + 1 - (21.6 + up) * s, s, () => form(g, "M-3.4 0L-2.8-6L3.4-6L3.4 0ZM-5.2-.4L5.2-.4L5.2.8L-5.2.8Z", c(ink.line, 0.9, 0.34), 0.4), turn);
  const lanternFoot = (x: number) => Math.min(1, hill(x) + 19);
  const lantern = (g: Pen, x: number) => {
    const y = lanternFoot(x);
    draw(g, `M${x} ${y + 1}L${x} ${y - 9}`, 1, wood(1));
    plate(g, x - 1.9, y - 14, 3.8, 5, 0.7, light ? c(ink.cream, 0.9) : "rgb(255,222,150)", 0.5);
    form(g, `M${x - 2.8} ${y - 13.8}L${x} ${y - 16.6}L${x + 2.8} ${y - 13.8}Z`, c(ink.red, 0.94, 0.7), 0.4);
  };
  /** The one who sits in the snow with a cup, skis stuck in beside them. */
  const skisInSnow = (g: Pen, x: number, y: number, tints: readonly Rgb[]) => tints.forEach((tint, i) => {
    const [a, lean] = [x + i * 4.4, (i % 2 ? 1 : -1) * 1.2];
    draw(g, `M${a} ${y}L${a + lean} ${y - 23}q0-3 1.8-3.4`, 1.7, c(tint, 0.95, 0.84));
    draw(g, `M${a + lean * 0.5 - 1} ${y - 11}l2.4 0`, 1.3, c(ink.line, 0.9, 0.3));
  });


  // ── What takes them down ──
  const sledge = (g: Pen, who: number, second: number) => {
    draw(g, "M-9 0L8 0q3.6-.4 3-4M-6 0L-6-3.4M5 0L5-3.4", 1.1, c(ink.bark, 0.95, 0.76));
    plate(g, -9, -4.4, 18, 1.6, 0.6, c(ink.red, 0.95, 0.86), 0.4);
    somebody(g, -3.4, -0.6, 17, wool[who], { sits: true, near: 1, far: 0.8, lean: -0.03 });
    somebody(g, -7.6, -0.8, 13, wool[second], { sits: true, near: 1.2, far: 1.1, lean: -0.03 });
  };
  const skier = (g: Pen, who: number, bent: number, arms = 0.7) => {
    draw(g, "M-9 .4L8 .4q2.4-.2 3-2", 1.1, c(ink.blue, 0.95, 0.86));
    somebody(g, -1, 0, 17, wool[who], { lean: bent, near: arms, far: arms * 0.7, step: 0.12 });
    draw(g, "M4.4-7L-3 .2M3.4-7.4L-6 0", 0.6, c(ink.line, 0.8, 0.6));
  };
  const lane = (x: number, on?: string) => Math.min(-1.4, hill(x) + (on === "falls" ? NEAR - 6 : NEAR));
  /** How far somebody has come, from 0 to 1. */
  const shareOf = (r: (typeof RUNS)[number], t: number) => ((((t - r.starts) / r.takes) % 1) + 1) % 1;
  const along = (u: number) => TOP + (FORT.x + 24 - TOP) * (u * 0.7 + smooth(u) * 0.3);
  const spray = (g: Pen, x: number, y: number, t: number, k: number) => {
    for (let i = 0; i < 5; i++) {
      const v = ((t / 60) * 100 + i / 5) % 1;
      disc(g, x + v * 13 * k, y - Math.sin(v * Math.PI) * 6 * k, 0.5 + v * 1.3 * k, light ? shine(ink.shade, 0.8 * (1 - v)) : `rgba(226,234,250,${0.7 * (1 - v)})`, 0);
    }
  };
  const ski = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, 1, () => (g.scale(-1, 1), draw(g, "M-9 0L8 0q2.4-.2 3-2", 1.1, c(ink.blue, 0.95, 0.86))), turn);
  /** Halfway one ski goes its own way. Its owner looks after it for a while, and then goes down as well, sitting. */
  const falls = (g: Pen, t: number, r: (typeof RUNS)[number]) => {
    const u = shareOf(r, t);
    const [over, on] = [0.3, 0.56];
    const down = 118;
    const x = u < over ? TOP + (down - TOP) * (u / over) ** 1.2 : u < on ? down : down + (FORT.x + 20 - down) * ((u - on) / (1 - on)) ** 1.5;
    const y = lane(x, r.on);
    if (u < over) {
      const wild = u / over;
      spray(g, x + 9, lane(x + 9, r.on), t, 0.7);
      at(g, x, y, 1, () => (g.scale(-1, 1), skier(g, r.who, 0.03 + Math.sin((t / 60) * TAU * 86) * 0.03 * wild, 1.3 + Math.sin((t / 60) * TAU * 104) * 0.6 * wild)), slope(x));
      return;
    }
    const gone = down - 8 - 250 * ((u - over) / 0.2) ** 1.5;
    if (gone > FORT.x + 20) ski(g, gone, lane(gone, r.on), slope(gone));
    const slides = u > on;
    if (slides) spray(g, x + 6, y, t, 0.5);
    ski(g, x - 4, y + 0.4, slope(x));
    at(g, x + 2, y + 1.4, 1, () => somebody(g, 0, 0, -17, wool[r.who], { sits: true, near: slides ? 2 : 1.1, far: slides ? 1.9 : 0.3, lean: -0.05 }), slope(x) * (slides ? 0.8 : 0));
    if (!slides) for (let i = 0; i < 3; i++) {
      const a = (t / 60) * TAU * 40 + (i * TAU) / 3;
      disc(g, x + 1 + Math.cos(a) * 5, y - 16 + Math.sin(a) * 1.4, 0.7, c(ink.gold, 0.98, 0.95), 0);
    }
  };
  const run = (g: Pen, r: (typeof RUNS)[number], t: number, from: number) => {
    if (r.on === "falls") return falls(g, t, r);
    const u = shareOf(r, t);
    const x = along(u);
    if (x < from - 20) return;
    const hop = r.on === "tyre" ? Math.abs(Math.sin(u * 26)) * 2.6 * Math.sin(u * Math.PI) : 0;
    spray(g, x + 9, lane(x + 9), t, Math.sin(u * Math.PI));
    at(g, x, lane(x) - hop, 1, () => {
      g.scale(-1, 1);
      if (r.on === "sledge") sledge(g, r.who, 3);
      else if (r.on === "skis") skier(g, r.who, 0.06 + Math.sin((t / 60) * TAU * 32) * 0.015, 0.8);
      else {
        disc(g, 0, -2.4, 9.4, c(ink.line, 0.9, 0.36), 0.6, 3);
        disc(g, 0, -3.4, 5, c(ink.gold, 0.94, 0.84), 0.4, 1.3);
        somebody(g, -1, 0, 15, wool[r.who], { sits: true, near: 2, far: 2.2, lean: -0.05 + Math.sin(u * 20) * 0.03 });
      }
    }, (r.on === "tyre" ? Math.sin(u * 22) * 0.14 : 0) + slope(x) * (lane(x) < -1.5 ? 1 : 0.2));
  };
  /** The fort: snow bricks, a flag, and somebody small who defends it. It is nearer than the lane. */
  const fort = (g: Pen, t: number) => {
    const { x, w } = FORT;
    const throws = ((t / 60) * 20) % 1;
    somebody(g, x + 14, -5, -15, wool[3], { up: true, near: 1.1 + Math.sin(throws * Math.PI) * 0.9, far: 0.8 });
    somebody(g, x + 40, -6, -14, wool[6], { up: true, near: 1.4, far: 1.2 });
    draw(g, `M${x + w - 5} -16L${x + w - 5} -37`, 1, wood(1));
    const wave = Math.sin((t / 60) * TAU * 20) * 1.2;
    form(g, `M${x + w - 5} -37Q${x + w - 10} ${-37 + wave} ${x + w - 17} ${-34 + wave}L${x + w - 5} -29Z`, c(ink.red, 0.95, 0.8), 0.4);
    const brick = light ? "rgb(236,243,252)" : "rgb(150,166,204)";
    const seam = light ? shine(ink.shade, 0.9) : "rgb(98,114,158)";
    form(g, `M${x - 3} 3L${x} -13L${x + 6} -13L${x + 6} -17L${x + 14} -17L${x + 14} -13L${x + 24} -13L${x + 24} -17L${x + 32} -17L${x + 32} -13L${x + 43} -13L${x + 43} -17L${x + 51} -17L${x + 51} -13L${x + 58} -13L${x + 58} -17L${x + w} -17L${x + w + 4} 3Z`, brick, 0.5);
    for (const [k, y] of [[0, -9], [1, -4.6], [0, -0.2]] as const) {
      draw(g, `M${x - 1} ${y}L${x + w + 1} ${y}`, 0.6, seam);
      for (let v = x + 5 + k * 5; v < x + w; v += 10) draw(g, `M${v} ${y - 4.2}L${v} ${y}`, 0.6, seam);
    }
  };

  const rope = (x: number) => hill(x) - ROPE.high;
  const wheel = (g: Pen, x: number) => {
    draw(g, `M${x} ${hill(x)}L${x} ${rope(x) - 4}`, 2.4, c(ink.line, 0.84, 0.5));
    disc(g, x, rope(x) - 3, 5, c(ink.red, 0.92, 0.76), 0.6);
    disc(g, x, rope(x) - 3, 1.4, c(ink.cream), 0.3);
  };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([140, 186, 232], [40, 56, 116]), pick([246, 236, 236], [156, 110, 150]));
        stars(g, from, RIGHT, -60);
        peaks(g, from);
        // Two rises behind, blue with distance, and the wood on them.
        land(g, from, RIGHT, (x) => rise(x) - 2, 0, light ? "rgb(214,226,244)" : shine(ink.shade, 0.42));
        const q = seeded(6);
        for (let x = -880; x < RIGHT; x += 9 + q() * 16) if (x > from) fir(g, seeded(Math.round(x + 900)), x, rise(x), 14 + q() * 14, pick(0.44, 0.34));
        for (const [x, s] of [[-222, 0.62], [-272, 0.56], [-322, 0.6], [-560, 0.64], [-618, 0.54]] as const) if (x > from) {
          // Each on a drift of its own, in front of the trees.
          disc(g, x, rise(x) + 5.4, 40 * s, light ? "rgb(226,235,248)" : "rgb(98,116,164)", 0, 6);
          hut(g, x, rise(x) + 3, s);
        }
        snowfield(g, from, RIGHT, hill, 4);
        // The lane they have made, and what the others left in the snow.
        for (const [d, w] of [[2.6, 1.3], [5, 0.9], [9, 1.1]] as const) {
          let line = "";
          for (let x = 168; x > -130; x -= 8) line += `${line ? "L" : "M"}${x} ${(hill(x) + d + Math.sin(x * 0.03 + d) * 0.8).toFixed(1)}`;
          draw(g, line, w, light ? "rgba(170,194,226,.8)" : "rgba(90,110,160,.5)");
        }
        for (let i = 0; i < 9; i++) draw(g, `M${-230 - i * 34} ${3 + (i % 3)}q12-2 26 0`, 0.8, light ? "rgba(170,194,226,.7)" : "rgba(90,110,160,.45)");
        hut(g, 206, hill(206) + 1, 0.96);
        for (const [x, h] of [[-30, 34], [-236, 40], [-350, 46], [-376, 34], [-470, 40], [-500, 50], [-690, 42]] as const) if (x > from) fir(g, seeded(Math.abs(x)), x, hill(x) + 1.4, h, pick(0.74, 0.48));
        for (const x of [ROPE.from, ROPE.to]) wheel(g, x);
        if (!light) for (const x of LANTERNS) (pool(g, x, lanternFoot(x) + 1, 26, ink.lamp, 0.62, 7), glow(g, x, lanternFoot(x) - 11, 15, ink.lamp, 0.5));
        pool(g, SNOWMAN - 3, hill(SNOWMAN) + 1, 13, pick([86, 100, 158], [10, 12, 34]), pick(0.34, 0.5));
        snowman(g, SNOWMAN, 1.05, ink.red);
        snowman(g, -410, 1, ink.blue);
        hat(g, -410, 1);
        if (!light) pool(g, -66, hill(-66) + 1, 44, ink.lamp, 0.5, 6);
        lampPost(g, -66, hill(-66), 36);
        for (const x of [-236, -440, -596]) if (x > from) lampPost(g, x, hill(x), 34);
        // The bank in front, with the lesson on it: it is nearer, so all of it is a little larger.
        land(g, 18, RIGHT, (x) => bank(x) - 1.2, 3, light ? "rgb(206,220,242)" : "rgb(92,110,156)");
        snowfield(g, 18, RIGHT, bank, 4, 1);
        for (let i = 0; i < 7; i++) draw(g, `M${64 + i * 24} ${bank(64 + i * 24) + 3.6 + (i % 3)}q9-1.6 19-.8`, 0.8, light ? "rgba(170,194,226,.7)" : "rgba(90,110,160,.55)");
        skisInSnow(g, 64, bank(64) + 1, [ink.blue, ink.gold, ink.red]);
        plate(g, 80, bank(84) - 5, 15, 2, 0.5, wood(1), 0.4);
        draw(g, `M82.4 ${bank(84) - 3}l0 4M92.6 ${bank(84) - 3}l0 4`, 1.3, wood(0.9));
        // Those who watch, and the one who shows how it is done.
        somebody(g, -97, hill(-97) - 3, 13, wool[2], { near: 1.7, far: 1.2, step: 0.1 });
        somebody(g, 186, hill(186), -20, wool[5], { near: 1.1, far: 0.2 });
        somebody(g, -84, hill(-84) - 3, 20, wool[4], { near: 1.6, far: 0.4 });
        somebody(g, 87, bank(87) - 0.4, -20, { ...wool[1], hat: "bobble", hatInk: ink.red }, { sits: true, near: 1.35, far: 1.2 });
        for (const [x, s, i, near] of [[-298, -18, 5, 0.8], [-396, 13, 0, 1.6], [-530, 18, 2, 0.3], [-540, 12, 3, 1.3]] as const) if (x > from) somebody(g, x, hill(x), s, wool[i], { near, step: 0.4 });
      },
      moves: (g, t, from) => {
        steam(g, 206 + 16, hill(206) - 39, 18, t, 12, 1, 0.5);
        // The rope comes down over their heads and goes up at their hands.
        const span = ROPE.to - ROPE.from;
        for (const lift of [0, -7]) {
          let d = "";
          for (let x = ROPE.from; x <= ROPE.to; x += 6) d += `${d ? "L" : "M"}${x} ${(rope(x) + 1.6 + lift).toFixed(1)}`;
          draw(g, d, 0.7, c(ink.line, 0.8, 0.6));
        }
        const goes = (t / 60) * 9;
        for (let i = 0; i < span / ROPE.every; i++) {
          const x = ROPE.from + ((i * ROPE.every + (goes % 1) * ROPE.every) % span);
          const who = (((i - Math.floor(goes)) % 9) + 9) % 9;
          const seen = smooth((x - ROPE.from) / 10) * smooth((ROPE.to - x) / 10);
          g.save();
          g.globalAlpha = seen;
          draw(g, `M${x} ${rope(x) + 1.6}l0 5`, 0.8, c(ink.line, 0.8, 0.6));
          draw(g, `M${x - 1.8} ${rope(x) + 6.6}l3.6 0`, 1.4, c(ink.red, 0.95, 0.86));
          if (who % 3 !== 1) {
            somebody(g, x - 5, hill(x - 5) + 0.4, who % 2 ? 13 : 16, wool[(who * 2 + 2) % 7], { near: 1.5, far: 1.2, lean: -0.02, step: 0.1 });
            draw(g, `M${x - 12} ${hill(x - 12) + 0.8}L${x + 2} ${hill(x + 2) + 0.8}`, 1, c(ink.gold, 0.95, 0.84));
          }
          g.restore();
        }
        for (const r of RUNS) run(g, r, t, from);
        // The lanterns are on this side of all that comes down.
        for (const x of LANTERNS) lantern(g, x);
        // To the one in the tyre the snowman lifts his hat.
        const passed = SNOWMAN + 16 - along(shareOf(RUNS[1], t));
        const hop = smooth(passed / 10) * smooth((44 - passed) / 26);
        hat(g, SNOWMAN + hop * 1.6, 1.05, hop * 6, hop * 0.34);
        fort(g, t);
        // First the teacher, then one after the other: arms out, knees bent, and up again.
        const lesson = (t / LESSON.every) % 1;
        const does = (late: number) => {
          const u = lesson - late;
          return smooth(u / 0.1) * smooth((0.34 - u) / 0.1);
        };
        const inPlough = (x: number, tall: number, who: number, late: number, wobbles: number) => {
          const k = does(late);
          const y = bank(x) + 0.6;
          const shaky = Math.sin((t / 60) * TAU * 60) * 0.02 * k * wobbles;
          draw(g, `M${x - 9} ${y + 1.2}L${x + 7} ${y - 0.4 - k}M${x - 8} ${y - 1.4 + k}L${x + 8} ${y + 0.4}`, 1.2, c([ink.red, ink.blue, ink.gold, ink.pine][who % 4], 0.95, 0.86));
          at(g, x, y, 1, () => (g.scale(1, 1 - 0.1 * k), somebody(g, 0, 0, tall, wool[who], { near: 0.3 + k * 0.8, far: 0.2 + k * 0.9, lean: 0.01 + k * 0.03 + shaky, step: 0.2 + k * 0.2 })));
        };
        inPlough(LESSON.at, 23, 2, 0, 0);
        LESSON.pupils.forEach((x, i) => inPlough(x, -16 + (i % 2) * 2, [3, 6, 0][i], 0.2 + i * 0.12, 1 + i));
        cord(g, [-66, hill(-66) - 32], [ROPE.from, rope(ROPE.from) - 6], 4, t, { tints: CANDLES });
        if (from < -240) (cord(g, [-440, -33], [-236, -36], 12, t, { tints: CANDLES }), cord(g, [-596, -33], [-440, -33], 10, t, { tints: CANDLES }));
        const v = (((t / 60) * 20) % 1) * 1.6 - 0.6;
        if (v > 0) disc(g, FORT.x + 6 - v * 70, -17 - Math.sin(v * Math.PI) * 13, 1.4, white, 0.3);
        flakes(g, from, RIGHT, t, 4, 26);
      },
    },
  };
};
