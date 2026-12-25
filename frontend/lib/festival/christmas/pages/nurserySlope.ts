import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The hill falls from right to left: how high its snow is at x. Those who come down keep to the near side of it, those who go up to the far side. */
const hill = (x: number) => -5 - 58 * smooth((x + 70) / 250) - Math.sin(x * 0.045) * 1.6 * smooth((x + 60) / 90);
const NEAR = 7;
const slope = (x: number) => Math.atan2(hill(x + 2) - hill(x - 2), 4);
/** The rope with handles that takes everyone back up, between two wheels. */
const ROPE = { from: -46, to: 176, high: 16, every: 37 };
/** Ways down, each with its own time in seconds; every one goes evenly into a minute. */
const RUNS = [
  { from: 168, to: -120, takes: 15, starts: 0, who: 0, on: "sledge" },
  { from: 160, to: -96, takes: 20, starts: 7, who: 3, on: "skis" },
  { from: 150, to: -140, takes: 12, starts: 4, who: 6, on: "tyre" },
  { from: 166, to: 40, takes: 30, starts: 12, who: 1, on: "falls" },
] as const;

/** TIL: the nursery slope. Everybody here has just learned one thing, and most of them by falling over. */
export const nurserySlope: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, wool, fir, white, window, snowOn, snowfield, land, flakes, cord, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at } = pens;
  const wood = (k: number) => c(ink.wood, k, k * 0.72);

  const peaks = (g: Pen, from: number) => {
    const rock = (seed: number, foot: number, high: number, tint: Rgb, k: number) => {
      const q = seeded(seed);
      for (let x = RIGHT + 60; x > -940; x -= 74 + q() * 40) {
        const [w, h] = [70 + q() * 46, high * (0.7 + q() * 0.4)];
        if (x + w < from) continue;
        form(g, `M${x - w} ${foot}L${x - w * 0.36} ${foot - h * 0.66}L${x} ${foot - h}L${x + w * 0.44} ${foot - h * 0.54}L${x + w} ${foot}Z`, c(tint, k, k * 0.7), 0);
        // Their light side is snow, the other keeps the evening.
        form(g, `M${x} ${foot - h}L${x - w * 0.36} ${foot - h * 0.66}L${x - w * 0.22} ${foot - h * 0.6}L${x - w * 0.1} ${foot - h * 0.72}L${x + w * 0.05} ${foot - h * 0.56}L${x + w * 0.16} ${foot - h * 0.68}L${x + w * 0.44} ${foot - h * 0.54}Z`, light ? "rgba(255,255,255,.92)" : shine(ink.shade, 0.5), 0);
      }
    };
    rock(3, -26, 78, ink.dusk, 0.5);
    mist(g, from, RIGHT, -80, -20, pick([230, 238, 250], [60, 66, 112]), pick(0.7, 0.5));
    rock(14, -12, 48, mix(ink.dusk, ink.pine, 0.3), 0.6);
  };
  /** The hut at the top where one gets warm again. */
  const hut = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    box(g, 26, -34, 7, 14, c(ink.stone, 0.9, 0.6));
    snowOn(g, "M25.4-34L33.6-34", 2);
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
    form(g, "M-3.4-22L-2.8-27.6L3.4-27.6L3.4-22.2ZM-5-22L5.2-22.2L5.2-21.2L-5-21Z", c(ink.line, 0.9, 0.34), 0.4);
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
  const lane = (x: number) => hill(x) + NEAR;
  /** One of them on their way. `u` from 0 at the top to 1 when they have come to a stop. */
  const run = (g: Pen, r: (typeof RUNS)[number], t: number, from: number) => {
    const u = ((((t - r.starts) / r.takes) % 1) + 1) % 1;
    const seen = smooth(u * 14) * smooth((1 - u) * 12);
    if (seen < 0.02) return;
    const go = u < 0.5 ? 2 * u * u : 1 - 2 * (1 - u) ** 2;
    const x = r.from + (r.to - r.from) * (u * 0.35 + go * 0.65);
    if (x < from) return;
    g.save();
    g.globalAlpha = seen;
    const tilt = slope(x);
    const hop = r.on === "tyre" ? Math.abs(Math.sin(u * 26)) * 2.4 * Math.sin(u * Math.PI) : 0;
    // Snow that is thrown up behind them.
    const fast = Math.sin(u * Math.PI);
    if (r.on !== "falls" || u < 0.5)
      for (let i = 0; i < 5; i++) {
        const k = (t * 1.7 + i / 5) % 1;
        disc(g, x + 9 + k * 13 * fast, lane(x + 9) - Math.sin(k * Math.PI) * 6 * fast, 0.5 + k * 1.3 * fast, light ? shine(ink.shade, 0.8 * (1 - k)) : `rgba(226,234,250,${0.7 * (1 - k)})`, 0);
      }
    if (r.on === "falls") {
      // Halfway, one ski goes its own way. The rest is spent sitting in the snow.
      const over = smooth((u - 0.44) / 0.07);
      if (over < 0.5) at(g, x, lane(x), 1, () => (g.scale(-1, 1), skier(g, r.who, 0.03 + Math.sin(t * 9) * 0.03, 1.3 + Math.sin(t * 11) * 0.5)), tilt);
      else {
        somebody(g, x + 2, lane(x) + 1.6, -17, wool[r.who], { sits: true, near: 0.9 + Math.sin((t / 6) * 5 * TAU) * 0.3, far: 1.4, lean: -0.06 });
        for (const [dx, a] of [[-11, -1.1], [13, 0.5]]) at(g, x + dx, lane(x + dx) - 5, 1, () => draw(g, "M-8 0L7 0q2.4-.2 3-2", 1.1, c(ink.blue, 0.95, 0.86)), a);
        for (let i = 0; i < 3; i++) {
          const a = (t / 60) * TAU * 40 + (i * TAU) / 3;
          disc(g, x + 1 + Math.cos(a) * 5, lane(x) - 15.4 + Math.sin(a) * 1.4, 0.7, c(ink.gold, 0.98, 0.95), 0);
        }
      }
    } else
      at(g, x, lane(x) - hop, 1, () => {
        g.scale(-1, 1);
        if (r.on === "sledge") sledge(g, r.who, 3);
        else if (r.on === "skis") skier(g, r.who, 0.07, 0.8);
        else {
          disc(g, 0, -2.4, 9.4, c(ink.line, 0.9, 0.36), 0.6, 3);
          disc(g, 0, -3.4, 5, c(ink.gold, 0.94, 0.84), 0.4, 1.3);
          somebody(g, -1, 0, 15, wool[r.who], { sits: true, near: 2, far: 2.2, lean: -0.05 + Math.sin(u * 20) * 0.03 });
        }
      }, (r.on === "tyre" ? Math.sin(u * 22) * 0.14 : 0) + tilt);
    g.restore();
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
        land(g, from, RIGHT, (x) => -22 - Math.sin(x * 0.012 + 2) * 12, 0, light ? "rgb(214,226,244)" : shine(ink.shade, 0.42));
        const q = seeded(6);
        for (let x = -880; x < RIGHT; x += 9 + q() * 16) if (x > from) fir(g, seeded(Math.round(x + 900)), x, -20 - Math.sin(x * 0.012 + 2) * 12, 14 + q() * 14, pick(0.44, 0.34));
        for (const [x, y, s] of [[-214, -14, 0.62], [-266, -18, 0.56], [-318, -22, 0.6], [-560, -24, 0.64], [-620, -18, 0.54]] as const) if (x > from) hut(g, x, y, s);
        snowfield(g, from, RIGHT, hill, 4);
        // The lane they have made, and what the others left in the snow.
        for (const [d, w] of [[2.6, 1.3], [5, 0.9], [9, 1.1]] as const) {
          let line = "";
          for (let x = 168; x > -130; x -= 8) line += `${line ? "L" : "M"}${x} ${(hill(x) + d + Math.sin(x * 0.03 + d) * 0.8).toFixed(1)}`;
          draw(g, line, w, light ? "rgba(170,194,226,.8)" : "rgba(90,110,160,.5)");
        }
        for (let i = 0; i < 9; i++) draw(g, `M${-160 - i * 34} ${3 + (i % 3)}q12-2 26 0`, 0.8, light ? "rgba(170,194,226,.7)" : "rgba(90,110,160,.45)");
        hut(g, 206, hill(206) + 1, 0.96);
        for (const [x, h] of [[-30, 34], [-150, 44], [-172, 32], [-350, 46], [-376, 34], [-470, 40], [-500, 50], [-690, 42]] as const) if (x > from) fir(g, seeded(Math.abs(x)), x, hill(x) + 1.4, h, pick(0.74, 0.48));
        for (const x of [ROPE.from, ROPE.to]) wheel(g, x);
        snowman(g, -112, 1.05, ink.red);
        snowman(g, -410, 1, ink.blue);
        lampPost(g, -66, hill(-66), 36);
        for (const x of [-236, -440, -596]) if (x > from) lampPost(g, x, hill(x), 34);
        // Those who watch, and the one who shows how it is done.
        somebody(g, -98, hill(-98), 13, wool[3], { near: 1.7, far: 1.2, step: 0.1 });
        somebody(g, 186, hill(186), -20, wool[2], { near: 1.1, far: 0.2 });
        somebody(g, -84, hill(-84), 20, wool[4], { near: 1.6, far: 0.4 });
        for (const [x, s, i, near] of [[-190, 19, 1, 0.3], [-200, 13, 6, 1.4], [-298, -18, 5, 0.8], [-396, 13, 0, 1.6], [-530, 18, 2, 0.3], [-540, 12, 3, 1.3]] as const) if (x > from) somebody(g, x, hill(x), s, wool[i], { near, step: 0.4 });
      },
      moves: (g, t, from) => {
        steam(g, 206 + 28.6, hill(206) - 33, 18, t, 12, 1, 0.5);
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
        cord(g, [-66, hill(-66) - 32], [ROPE.from, rope(ROPE.from) - 6], 4, t);
        if (from < -240) (cord(g, [-440, -33], [-236, -36], 12, t), cord(g, [-596, -33], [-440, -33], 10, t));
        // One small ball after the other goes to and fro at the foot of the hill.
        const v = ((t / 60) * 20) % 1;
        const bx = -120 - v * 66;
        if (bx > from) disc(g, bx, -14 - Math.sin(v * Math.PI) * 14, 1.4, white, 0.3);
        flakes(g, from, RIGHT, t, 5);
      },
    },
  };
};
