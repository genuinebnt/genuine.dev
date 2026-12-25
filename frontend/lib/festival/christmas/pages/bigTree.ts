import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { CANDLES, COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The tree on the square. It is so tall that whoever hangs its lowest ball needs a ladder. */
const TREE = { x: 92, foot: -6, tip: -77, half: 46 };
const ROWS = 8;
/** Seconds: from below to above, a row of lights every so often; before the minute is over they are all off again. */
const LIGHTS_ON = { from: 5, every: 4, off: 56 };
/** The crane reaches just over the star, low enough for a phone, which sees less of the sky. */
const CRANE = { x: 190, y: -106 };

/** Changelog: the great tree goes up, and every day something is added to it. */
export const bigTree: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, mist, somebody, wool, white, window, snowOn, snowfield, flakes, cord, bauble, star, lampPost, gift } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const wood = (k: number) => c(ink.wood, k, k * 0.74);
  const steel = c(ink.gold, 0.92, 0.74);

  // ── The square ──
  const palace = (g: Pen, x: number, w: number, h: number, i: number) => {
    const wall = c([ink.cream, ink.brick, ink.blue, ink.gold, ink.stone][i % 5], 0.62, 0.36);
    plate(g, x, -h, w, h, 0.4, wall, 0.5);
    box(g, x - 1.4, -h - 2, w + 2.8, 3, c(ink.stone, 0.8, 0.44));
    form(g, `M${x - 1} ${-h - 2}L${x + 4} ${-h - 11}L${x + w - 4} ${-h - 11}L${x + w + 1} ${-h - 2}Z`, c(mix(ink.dusk, ink.line, 0.5), 0.66, 0.36), 0.4);
    snowOn(g, `M${x + 0.4} ${-h - 4}L${x + 4} ${-h - 11}L${x + w - 4} ${-h - 11}L${x + w - 0.4} ${-h - 4}`, 2);
    const q = seeded(i * 11 + 2);
    const n = Math.floor(w / 9);
    for (let y = -h + 6; y < -20; y += 13) for (let k = 0; k < n; k++) window(g, x + ((k + 0.5) * w) / n - 2, y, 4, 7.6, q() < 0.6 ? 0.86 : 0.06);
    // Arcades below, with shops in them.
    for (let k = 0; k < n - 1; k++) {
      const [ax, r] = [x + 3 + (k * (w - 6)) / (n - 1), (w - 6) / (n - 1) / 2 - 1.2];
      if (!light) glow(g, ax + r + 1, -7, 9, ink.lamp, 0.36);
      form(g, `M${ax + 1} 0L${ax + 1}-8A${r} ${r} 0 0 1 ${ax + 1 + r * 2}-8L${ax + 1 + r * 2} 0Z`, light ? "rgb(255,232,184)" : "rgb(232,178,104)", 0.4);
    }
  };
  const townHall = (g: Pen, x: number) => {
    palace(g, x, 84, 58, 4);
    form(g, `M${x + 32} -58L${x + 32} -92L${x + 42} -118L${x + 52} -92L${x + 52} -58Z`, c(ink.stone, 0.72, 0.42), 0.5);
    snowOn(g, `M${x + 31}-91L${x + 42}-118L${x + 53}-91`, 2.2);
    disc(g, x + 42, -82, 6, light ? "#fff" : "rgb(255,236,190)", 0.6);
    draw(g, `M${x + 42}-82l0-4.4M${x + 42}-82l3 1.4`, 0.7, "rgb(50,40,50)");
  };

  // ── The tree ──
  /** Half of its width at a height, from 0 at the tip to 1 at the lowest branches. */
  const half = (u: number) => TREE.half * u ** 0.92;
  const yAt = (u: number) => TREE.tip + (TREE.foot - 12 - TREE.tip) * u;
  const tree = (g: Pen) => {
    const { x, foot } = TREE;
    box(g, x - 5, foot - 14, 10, 14, c(ink.bark, 0.94, 0.6));
    plate(g, x - 17, foot - 6, 34, 7, 1.4, c(ink.red, 0.94, 0.7), 0.6);
    const q = seeded(41);
    // Branch over branch from below, each a fan of needles with snow on its back.
    for (let layer = 0; layer < 14; layer++) {
      const u = 1 - layer / 14;
      const [w, y] = [half(u), yAt(u)];
      const n = Math.max(3, Math.round(w / 3.4));
      form(g, `M${x - w * 0.8} ${y}L${x} ${y - 15}L${x + w * 0.8} ${y}Z`, c(mix(ink.pine, [16, 40, 40], 0.5), 0.96, 0.6), 0);
      for (let i = 0; i <= n; i++) {
        const s = (i / n) * 2 - 1;
        const [bx, by] = [x + s * w * (0.94 + q() * 0.1), y + 3 - s * s * 3.4 + q() * 1.6];
        for (let k = 0; k < 7; k++) {
          const v = 0.42 + k * 0.1;
          const [px, py] = [x + (bx - x) * v, y - 9 + (by - y + 9) * v];
          draw(g, `M${px.toFixed(1)} ${py.toFixed(1)}l${(s * 5 + (q() - 0.5) * 4).toFixed(1)} ${(3.4 + q() * 2.4).toFixed(1)}`, 1.15, c(mix(ink.pine, q() < 0.5 ? [20, 60, 48] : [120, 170, 130], q() * 0.5), 0.96, 0.84));
        }
        if (q() < 0.7) draw(g, `M${(x + (bx - x) * 0.7).toFixed(1)} ${(y - 9 + (by - y + 9) * 0.7).toFixed(1)}L${bx.toFixed(1)} ${by.toFixed(1)}`, 1.5, white);
      }
    }
  };
  /** Where a lamp hangs: row by row, along the garland that sags across the front. */
  const lampAt = (row: number, v: number) => {
    const u = 1 - (row + 0.4) / (ROWS + 0.2);
    return [TREE.x + (v * 2 - 1) * half(u) * 0.86, yAt(u) - 1 + 4 * v * (1 - v) * (3 + 5 * u)] as const;
  };
  const BALLS = Array.from({ length: 22 }, (_, i) => {
    const q = seeded(i * 7 + 3);
    q();
    const u = 0.24 + 0.74 * ((i * 0.618) % 1);
    return { x: TREE.x + (q() * 2 - 1) * half(u) * 0.76, y: yAt(u) - 4 + q() * 4, r: 1.7 + q() * 1.1, tint: [ink.red, ink.gold, ink.blue, ink.cream][i % 4] };
  });

  const crane = (g: Pen) => {
    const { x, y } = CRANE;
    plate(g, x - 13, -7, 26, 8, 1, c(ink.stone, 0.9, 0.56), 0.6);
    for (const v of [-4, 4]) draw(g, `M${x + v}-7L${x + v} ${y + 6}`, 1.3, steel);
    for (let v = -7; v > y + 12; v -= 8) draw(g, `M${x - 4} ${v}L${x + 4} ${v - 8}M${x + 4} ${v}L${x - 4} ${v - 8}M${x - 4} ${v}L${x + 4} ${v}`, 0.7, steel);
    plate(g, x - 7, y + 12, 13, 12, 1.2, c(ink.red, 0.94, 0.74), 0.6);
    box(g, x - 5, y + 14, 7, 6, light ? "rgb(206,226,242)" : "rgb(255,214,140)");
    for (const v of [y + 5, y + 10]) draw(g, `M${x - 128} ${v}L${x + 34} ${v}`, 1, steel);
    for (let v = x - 128; v < x + 34; v += 6) draw(g, `M${v} ${y + 10}L${v + 3} ${y + 5}L${v + 6} ${y + 10}`, 0.55, steel);
    box(g, x + 22, y + 10, 11, 8, c(ink.stone, 0.9, 0.5));
    snowOn(g, `M${x - 128} ${y + 4}L${x + 33} ${y + 4}`, 1.5);
  };
  const ladder = (g: Pen, x: number, lean: number, h: number) => {
    for (const v of [0, 6]) draw(g, `M${x + v} 0L${x + v + lean} ${-h}`, 1.2, wood(1));
    for (let u = 0.05; u < 1; u += 6 / h) draw(g, `M${x + lean * u} ${-h * u}l6 0`, 0.9, wood(1));
  };
  /** A scaffold with floors, for those who do the upper rows. */
  const scaffold = (g: Pen, x: number, w: number, floors: readonly number[]) => {
    const top = Math.min(...floors) - 11;
    for (const v of [x, x + w]) draw(g, `M${v} 0L${v} ${top}`, 1.3, c(ink.stone, 0.95, 0.7));
    [0, ...floors].forEach((y, i, all) => {
      const next = all[i + 1] ?? top;
      draw(g, i % 2 ? `M${x} ${y}L${x + w} ${next}` : `M${x + w} ${y}L${x} ${next}`, 0.7, c(ink.stone, 0.8, 0.5));
      if (y) (plate(g, x - 2, y, w + 4, 2, 0.4, wood(1), 0.4), draw(g, `M${x} ${y - 8}L${x + w} ${y - 8}`, 0.8, c(ink.stone, 0.95, 0.7)));
    });
  };

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([150, 186, 224], [40, 52, 110]), pick([254, 226, 206], [140, 96, 132]));
        stars(g, from, RIGHT, -66);
        for (let x = FARTHEST, i = 0; x < RIGHT; i++) {
          const w = 40 + ((i * 17) % 23);
          if (x + w > from) palace(g, x, w, 40 + ((i * 13) % 26), i);
          x += w + 1;
        }
        for (const x of [-110, -470]) if (x + 84 > from) townHall(g, x);
        mist(g, from, RIGHT, -54, 0, pick([248, 236, 232], [86, 66, 104]), pick(0.55, 0.34));
        snowfield(g, from, RIGHT, (x) => -1.4 - Math.sin(x * 0.02) * 0.7, 2);
        for (const x of [-126, -20, -260, -386, -520, -660]) if (x > from) lampPost(g, x, -0.6, 36);
        if (!light) glow(g, TREE.x, -50, 90, ink.lamp, 0.16);
        tree(g);
        crane(g);
        scaffold(g, 24, 22, [-24, -48]);
        ladder(g, 134, -12, 40);
        // What is still to be hung, in crates.
        for (const [x, tint] of [[-14, ink.red], [2, ink.gold]] as const) {
          plate(g, x, -9, 14, 9, 0.6, wood(0.94), 0.5);
          for (let i = 0; i < 3; i++) disc(g, x + 3.4 + i * 3.6, -9.6, 2.2, c(tint, 0.96, 0.88), 0.4);
        }
        gift(g, 104, 0.4, 11, 8, ink.blue, ink.gold);
        gift(g, 72, 0.4, 9, 10, ink.plum, ink.cloth);
        const s = 17;
        somebody(g, 38, -48, s, wool[0], { near: 1.4, far: 1.1 });
        somebody(g, 36, -24, s, wool[2], { near: 1.5, far: 0.9 });
        somebody(g, 131, -17, -s, wool[3], { near: 1.7, far: 1.3, step: 0.3 });
        somebody(g, 146, 0, -s, wool[1], { near: 1.2, far: 1 });
        somebody(g, 18, 0, s, wool[5], { near: 0.9, far: 0.2 });
        // On this side is everybody else.
        for (const [x, i, size, near] of [[-34, 4, 17, 1.4], [-42, 3, 11, 1.7], [-60, 2, 17, 0.2], [-68, 6, 16, 1.2], [-92, 0, 11, 1.8], [-100, 1, 17, 0.3], [-146, 5, 18, 0.4], [-174, 6, -11, 0.6], [-164, 4, -17, 0.3], [-230, 2, 17, 0.8], [-290, 1, 17, 0.4], [-300, 3, 11, 1.2], [-350, 0, -17, 0.4], [-430, 5, 17, 0.3], [-560, 4, 17, 0.5], [-610, 2, -17, 0.4]] as const) if (x > from) somebody(g, x, 0.2, size, wool[i], { near, step: near < 0.6 ? 0.5 : 0.12 });
      },
      moves: (g, t, from) => {
        for (const [a, b] of [[-126, -20], [-260, -126], [-386, -260], [-520, -386], [-660, -520]]) if (b > from) cord(g, [a, -36], [b, -36], 9, t, { tints: CANDLES });
        // A list of what is done, as tall as a person. The last thing on it is the star.
        if (from < -196) {
          for (const x of [-214, -186]) draw(g, `M${x} 0L${x}-30`, 1.4, wood(1));
          plate(g, -217, -32, 34, 22, 1, c(ink.cream, 0.98, 0.84), 0.6);
          ["tree", "lights", "star"].forEach((words, i) => {
            label(g, words, -196, -26.4 + i * 6.2, 4.6, "rgb(80,56,48)", "700 {} ui-rounded, system-ui, sans-serif");
            if ([true, t > 40 && t < 57, t > 37 && t < 55][i]) draw(g, `M-213 ${-26.6 + i * 6.2}l1.4 1.8l2.8-4`, 0.9, c(ink.pine, 1, 0.9));
          });
          snowOn(g, "M-217-32.4L-183-32.4", 2);
        }
        // The star comes over on the crane and is let down on the tip.
        const over = smooth((t - 2) / 26);
        const down = smooth((t - 28) / 9);
        const away = smooth((t - 54) / 5);
        const sx = CRANE.x - 26 + (TREE.x - CRANE.x + 26) * over;
        const set = down * (1 - away);
        const swing = Math.sin((t / 60) * TAU * 14) * 0.1 * (1 - down);
        const sy = CRANE.y + 20 + set * (TREE.tip - 3 - CRANE.y - 20);
        const x = sx + (CRANE.x - 26 - sx) * away;
        plate(g, x - 3.4, CRANE.y + 9, 6.8, 3, 0.8, c(ink.red, 0.94, 0.8), 0.4);
        BALLS.forEach((b, i) => {
          disc(g, b.x, b.y, b.r, c(b.tint, 0.96, 0.88), 0.35);
          disc(g, b.x - b.r * 0.35, b.y - b.r * 0.35, b.r * 0.26, `rgba(255,255,255,${0.6 + 0.3 * Math.sin((t / 60) * TAU * 12 + i)})`, 0);
        });
        // Row after row of lights.
        const off = 1 - smooth((t - LIGHTS_ON.off) / 2);
        for (let row = 0; row < ROWS; row++) {
          const on = smooth((t - LIGHTS_ON.from - row * LIGHTS_ON.every) / 1.6) * off;
          const n = Math.max(3, 13 - row);
          const [a, b] = [lampAt(row, 0), lampAt(row, 1)];
          const m = lampAt(row, 0.5);
          draw(g, `M${a[0]} ${a[1]}Q${m[0]} ${m[1] * 2 - a[1]} ${b[0]} ${b[1]}`, 0.6, c(ink.pine, 0.6, 0.34));
          for (let i = 0; i <= n; i++) {
            const [lx, ly] = lampAt(row, i / n);
            const tint = COLOURED[(i + row) % 4];
            const bright = on * (0.72 + 0.28 * Math.sin((t / 60) * TAU * (12 + (i % 3) * 5) + i * 2 + row));
            if (on > 0.02) glow(g, lx, ly, light ? 5 : 5.4, light ? tint : mix(tint, ink.lamp, 0.4), (light ? 0.4 : 0.44) * bright);
            disc(g, lx, ly, 1.25, shine(mix(mix(tint, [70, 70, 80], light ? 0.1 : 0.55), [255, 246, 214], bright * 0.6), 1), 0.2);
          }
        }
        if (set > 0.6) glow(g, TREE.x, TREE.tip - 3, 26, ink.lamp, (light ? 0.5 : 0.9) * (set - 0.6) * 2.5);
        const hook = CRANE.y + 12;
        at(g, x, hook, 1, () => {
          const long = sy - hook;
          draw(g, `M0 0L0 ${long - 6}`, 0.6, c(ink.line, 0.86, 0.6));
          star(g, 0, long, 7, gold);
          star(g, 0, long, 3, light ? "rgb(255,240,190)" : "rgb(255,240,196)", Math.PI, 0);
        }, swing);
        // One who pulls the lights up on a line, and one who counts.
        somebody(g, 58, 0, 17, wool[6], { near: 1.3 + 0.4 * Math.sin((t / 60) * TAU * 30), far: 1.3 - 0.4 * Math.sin((t / 60) * TAU * 30), lean: -0.02 });
        bauble(g, 131 - 6, -40 + Math.sin((t / 60) * TAU * 9) * 0.6, 2.8, ink.red, 1.4, Math.sin((t / 60) * TAU * 12) * 0.1);
        flakes(g, from, RIGHT, t, 4, 6);
      },
    },
  };
};
