import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { CANDLES, COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

const FOOT = -5;
/** A house is this wide, and its door is this far from its left side. */
const HOUSE = { w: 130, door: 62, doorW: 28, doorH: 58 };
/** The three doors at which they sing, where the singers stand, and from when until when. */
const DOORS = [{ x: -118, from: 5, until: 17 }, { x: 12, from: 23, until: 35 }, { x: 142, from: 41, until: 53 }] as const;
/** The leader stands this far before the door. */
const BEFORE = 13;

/** Series, one of them: the star singers go from door to door, and each door is the next part. */
export const starSingers: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, somebody, wool, fir, window, snowOn, snowfield, flakes, cord, star } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const gold = c(ink.gold, 0.98, 0.94);
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  const WARM = light ? "rgb(255,232,186)" : "rgb(255,212,136)";
  const WALLS: readonly Rgb[] = [mix(ink.cream, ink.gold, 0.4), ink.brick, mix(ink.blue, ink.cream, 0.3), mix(ink.pine, ink.cream, 0.36), mix(ink.plum, ink.cream, 0.3), mix(ink.stone, ink.cream, 0.4)];
  const PAINTS: readonly Rgb[] = [ink.red, ink.pine, ink.plum, ink.red, ink.blue, ink.pine];

  const wreath = (g: Pen, x: number, y: number, r: number, seed: number) => {
    const q = seeded(seed);
    for (let i = 0; i < 90; i++) {
      const [a, k] = [q() * TAU, r * (0.72 + q() * 0.3)];
      const b = a + 1.1 + q() * 0.8;
      draw(g, `M${(x + Math.cos(a) * k).toFixed(1)} ${(y + Math.sin(a) * k).toFixed(1)}l${(Math.cos(b) * r * 0.42).toFixed(1)} ${(Math.sin(b) * r * 0.42).toFixed(1)}`, 0.8, c(mix(ink.pine, i % 3 ? ink.pine : [20, 50, 44], 0.7), 0.96, 0.88));
    }
    for (let i = 0; i < 6; i++) disc(g, x + Math.cos((i / 6) * TAU + 0.4) * r * 0.86, y + Math.sin((i / 6) * TAU + 0.4) * r * 0.86, r * 0.13, c(ink.red, 0.96, 0.9), 0.2);
    at(g, x, y + r * 0.9, r / 8, () => form(g, "M0 0C-5-4-6 3 0 0C6 3 5-4 0 0ZM0 0L-2.6 5L-.4 4ZM0 0L2.6 5L.4 4Z", c(ink.red, 0.96, 0.9), 0.4));
  };
  const lantern = (g: Pen, x: number, y: number) => {
    draw(g, `M${x - 7} ${y - 9}L${x} ${y - 9}L${x} ${y - 6}`, 0.9, c(ink.line, 0.9, 0.5));
    if (!light) glow(g, x, y, 26, ink.lamp, 0.55);
    form(g, `M${x - 3} ${y - 4}L${x + 3} ${y - 4}L${x + 2.2} ${y + 5}L${x - 2.2} ${y + 5}Z`, WARM, 0.6);
    form(g, `M${x - 4.4} ${y - 4}L${x} ${y - 7.6}L${x + 4.4} ${y - 4}Z`, c(ink.line, 0.9, 0.4), 0.5);
    snowOn(g, `M${x - 3.6} ${y - 4.8}L${x} ${y - 7.6}L${x + 3.6} ${y - 4.8}`, 1.4);
  };

  // ── A house, from the step to the first floor; the rest is above the picture ──
  const front = (g: Pen, x: number, i: number) => {
    const n = ((i % 6) + 6) % 6;
    const { w, door, doorW, doorH } = HOUSE;
    const [wall, paint] = [WALLS[n], PAINTS[n]];
    box(g, x, -124, w, 124 + FOOT, c(wall, 0.8, 0.44));
    const q = seeded(n * 5 + 1);
    // Bricks where the plaster has gone, or beams, or boards.
    if (n % 3 === 1) for (let r = 0; r < 20; r++) for (let k = 0; k < 11; k++) draw(g, `M${x + 1 + k * 12 + (r % 2) * 6} ${-120 + r * 6}l${k * 12 + (r % 2) * 6 > w - 13 ? Math.max(0, w - 2 - k * 12 - (r % 2) * 6) : 11} 0`, 0.45, shine(ink.cream, light ? 0.44 : 0.13));
    else if (n % 3 === 2) for (let y = -120; y < FOOT; y += 6.6) draw(g, `M${x} ${y}L${x + w} ${y}`, 0.5, shine(ink.line, light ? 0.2 : 0.12));
    else for (const [a, b, e, f] of [[2, -124, 2, FOOT], [w - 3, -124, w - 3, FOOT], [0, -74, w, -74], [2, -72, 26, FOOT - 36], [w - 3, -72, w - 26, FOOT - 36]]) draw(g, `M${x + a} ${b}L${x + e} ${f}`, 3.6, c(ink.bark, 0.92, 0.6));
    box(g, x, FOOT - 9, w, 9, c(ink.stone, 0.74, 0.4));
    for (let k = 0; k < 8; k++) draw(g, `M${x + 5 + k * 16 + q() * 4} ${FOOT - 9}l0 9`, 0.5, shine(ink.line, 0.24));
    // The windows of the floor above, with their sills, and one long one below with a candle arch in it.
    for (const v of [12, 53, 94]) {
      const on = q() < 0.66;
      window(g, x + v, -112, 24, 27, on ? 0.95 : 0.1);
      if (on && n % 2) form(g, `M${x + v} -112L${x + v + 9} -112C${x + v + 8} -104 ${x + v + 4} -98 ${x + v} -96ZM${x + v + 24} -112L${x + v + 15} -112C${x + v + 16} -104 ${x + v + 20} -98 ${x + v + 24} -96Z`, c(ink.cloth, 0.95, 0.76), 0.3);
      for (const a of [v - 1, v + 11.2, v + 22.8]) box(g, x + a, -113, 2, 29, c(ink.cream, 1, 0.66));
      for (const y of [-113, -100, -86]) box(g, x + v - 1, y, 26, 1.8, c(ink.cream, 1, 0.66));
      for (const s of [-1, 1]) plate(g, x + v + (s < 0 ? -11 : 25), -113, 10, 29, 0.6, c(paint, 0.86, 0.56), 0.5);
      snowOn(g, `M${x + v - 3} -83.6L${x + v + 27} -83.6`, 2.8);
    }
    const wx = x + (n % 2 ? 108 : 8);
    if (n % 2 === 0) {
      window(g, wx, -60, 40, 32, 1);
      form(g, `M${wx + 6} -31L${wx + 6} -33C${wx + 8} -52 ${wx + 32} -52 ${wx + 34} -33L${wx + 34} -31Z`, "rgba(0,0,0,0)", 1.2);
      for (let k = 0; k < 5; k++) {
        const [cx, cy] = [wx + 8 + k * 6, -36 - Math.sin((k + 0.6) * 0.62) * 9];
        box(g, cx - 0.7, cy, 1.4, 4, c(ink.cream, 1));
        disc(g, cx, cy - 1.6, 0.9, "rgb(255,150,60)", 0, 1.6);
      }
      // The cat that lives here has seen them first.
      form(g, `M${wx + 28} -29C${wx + 27} -36 ${wx + 29} -38 ${wx + 31} -39L${wx + 31} -43L${wx + 33} -41L${wx + 35} -41L${wx + 37} -43L${wx + 37} -38C${wx + 39} -36 ${wx + 39} -32 ${wx + 38} -29Z`, c(ink.line, 0.86, 0.2), 0);
      for (const a of [wx - 1.4, wx + 19, wx + 39.4]) box(g, a, -61.4, 2.2, 34, c(ink.cream, 1, 0.66));
      for (const y of [-61.4, -46, -29]) box(g, wx - 1.4, y, 43, 2.2, c(ink.cream, 1, 0.66));
      snowOn(g, `M${wx - 3} -26L${wx + 43} -26`, 3);
    } else {
      window(g, wx, -58, 17, 30, 1);
      star(g, wx + 8.5, -44, 6, c(ink.red, 0.95, 0.9), 0, 0.5);
      for (const a of [wx - 1.4, wx + 16.4]) box(g, a, -59.4, 2.2, 32, c(ink.cream, 1, 0.66));
      for (const y of [-59.4, -29]) box(g, wx - 1.4, y, 20, 2.2, c(ink.cream, 1, 0.66));
      snowOn(g, `M${wx - 3} -26L${wx + 20} -26`, 3);
      box(g, x + 14, FOOT - 15, 20, 15, wood(0.9));
      fir(g, seeded(n + 40), x + 24, FOOT - 14, 36, pick(0.84, 0.6));
    }
    // The doorway: a frame with a small roof, and steps that somebody has swept.
    const dx = x + door;
    plate(g, dx - 4, -doorH + FOOT - 4, doorW + 8, doorH + 4, 0.8, c(ink.cream, 1, 0.66), 0.7);
    form(g, `M${dx - 10} ${-doorH + FOOT - 4}L${dx + doorW / 2} ${-doorH + FOOT - 14}L${dx + doorW + 10} ${-doorH + FOOT - 4}Z`, c(paint, 0.92, 0.6), 0.7);
    snowOn(g, `M${dx - 9} ${-doorH + FOOT - 4.6}L${dx + doorW / 2} ${-doorH + FOOT - 14}L${dx + doorW + 9} ${-doorH + FOOT - 4.6}`, 3.4);
    lantern(g, dx + doorW + 12, -46);
    plate(g, dx - 8, FOOT - 1, doorW + 16, 4.4, 0.8, c(ink.stone, 1, 0.66), 0.5);
    plate(g, dx + doorW / 2 - 4.6, -doorH + FOOT - 10, 9.2, 6.4, 0.8, c(ink.cream, 1, 0.8), 0.4);
    label(g, String(i + 9), dx + doorW / 2, -doorH + FOOT - 6.6, 5.2, "rgb(70,44,40)", "800 {} ui-serif, Georgia, serif");
    // A pipe where one house ends and the next begins.
    box(g, x - 1.4, -124, 2.8, 119, c(ink.stone, 0.7, 0.4));
  };
  /** A door that swings into the house. `open` from 0 to 1. */
  const door = (g: Pen, x: number, i: number, open: number) => {
    const n = ((i % 6) + 6) % 6;
    const { doorW, doorH } = HOUSE;
    const [dx, y] = [x + HOUSE.door, -doorH + FOOT];
    if (open > 0.01) {
      box(g, dx, y, doorW, doorH, light ? "rgb(246,214,164)" : "rgb(206,140,78)");
      if (!light) glow(g, dx + doorW / 2, y + 30, 58, ink.lamp, 0.8 * open);
      // A hall with a coat stand and a picture, and those who have come to listen.
      g.save();
      g.beginPath();
      g.rect(dx, y, doorW, doorH);
      g.clip();
      box(g, dx, FOOT - 3, doorW, 3, wood(0.9));
      plate(g, dx + 17, y + 9, 8, 10, 0.4, c(ink.pine, 0.7, 0.5), 0.6);
      somebody(g, dx + 18, FOOT, -44, { ...wool[(n * 2 + 4) % 7], hat: n % 2 ? "bun" : undefined, scarf: undefined, apron: n % 2 ? ink.cream : undefined }, { near: 0.95, far: 0.8 });
      somebody(g, dx + 9, FOOT, 25, { ...wool[(n + 3) % 7], hat: undefined, scarf: undefined, skirt: undefined }, { near: 1.5, far: 1.4 });
      g.restore();
    }
    const w = Math.max(3, doorW * Math.cos(open * Math.PI * 0.46));
    plate(g, dx, y, w, doorH, 0.6, c(PAINTS[n], 0.95, 0.68), 0.7);
    g.save();
    g.beginPath();
    g.rect(dx, y, w, doorH);
    g.clip();
    g.translate(dx, 0);
    g.scale(w / doorW, 1);
    g.translate(-dx, 0);
    for (const [a, b, e, f] of [[3.4, 5, 21, 20], [3.4, 31, 9, 22], [15.4, 31, 9, 22]]) plate(g, dx + a, y + b, e, f, 0.8, c(PAINTS[n], 0.78, 0.5), 0.5);
    wreath(g, dx + doorW / 2, y + 17, 8.4, n + 3);
    disc(g, dx + doorW - 3.4, y + 34, 1.4, gold, 0.4);
    g.restore();
  };

  // ── Those who go from door to door ──
  const GROUP: readonly (readonly [dx: number, s: number, who: number, near: number])[] = [[0, 42, 6, 1.2], [-17, 34, 3, 1.25], [-32, 44, 5, 1.1], [-46, 30, 0, 1.3], [-60, 40, 4, 1.15]];
  const singers = (g: Pen, x: number, t: number, walks: number, sings: number) => {
    for (let i = GROUP.length - 1; i >= 0; i--) {
      const [dx, s, who, near] = GROUP[i];
      const px = x + dx;
      const step = Math.sin(t * TAU + i * 1.7) * 0.75 * walks + 0.12 * (1 - walks);
      const y = -0.6 - Math.abs(Math.sin(t * TAU + i * 1.7)) * 0.7 * walks - Math.max(0, Math.sin((t / 2) * TAU + i)) * 0.5 * sings;
      const k = s / 30;
      // The star goes before them on its pole, and turns.
      if (i === 0) {
        const [sx, sy] = [px + 9 * k * 0.8, y - 66];
        draw(g, `M${px + 7} ${y - 13}L${sx} ${sy}`, 1.5, wood(1));
        glow(g, sx, sy, light ? 17 : 34, ink.lamp, light ? 0.6 : 0.85);
        star(g, sx, sy, 10, gold, (t / 60) * TAU * 6, 0.6);
        star(g, sx, sy, 5.4, light ? "rgb(255,246,214)" : "rgb(255,240,190)", (t / 60) * TAU * 6, 0.3);
        disc(g, sx, sy, 1.7, c(ink.red, 0.96, 0.9), 0.3);
      }
      somebody(g, px, y, s, wool[who], { near, far: near * 0.8, step, lean: 0.006 * Math.sin((t / 2) * TAU + i) * sings });
      const [hx, hy] = [px + 8.6 * k, y - 17.4 * k];
      if (i === 2) {
        // A lantern for whoever reads the words.
        if (!light) glow(g, hx + 1, hy + 4, 26, ink.lamp, 0.7);
        draw(g, `M${hx} ${hy}l0 2`, 0.6);
        plate(g, hx - 2.6, hy + 2, 5.2, 7.6, 1, WARM, 0.6);
        form(g, `M${hx - 3.4} ${hy + 2}l3.4-2.6l3.4 2.6Z`, c(ink.line, 0.9, 0.4), 0.4);
      } else if (i) {
        form(g, `M${hx - 3} ${hy - 1}l4.4-3.4l4.4 2.6l0 6l-4.4-2.4l-4.4 3Z`, c(ink.cream, 1, 0.94), 0.45);
        draw(g, `M${hx + 1.4} ${hy - 4.2}l0 5.4`, 0.4);
      }
      // A mouth that is open where the note is long.
      if (sings > 0.3) disc(g, px + 2.5 * k, y - 25.6 * k, 0.75 * k * (0.5 + 0.5 * Math.abs(Math.sin((t / 2) * TAU + i * 0.6))), "rgb(120,40,44)", 0);
    }
  };
  const notes = (g: Pen, x: number, t: number, sings: number) => {
    if (sings < 0.02) return;
    for (let i = 0; i < 7; i++) {
      const u = ((t / 60) * 14 + i / 7) % 1;
      const [nx, ny] = [x - 56 + ((i * 23) % 62) + Math.sin(u * 6 + i) * 4 + u * 12, -46 - u * 44];
      const tint = c(COLOURED[i % 4], 0.96, 0.95);
      g.save();
      g.globalAlpha = sings * smooth(u * 6) * smooth((1 - u) * 3);
      if (i % 3) (disc(g, nx, ny, 2.2, tint, 0, 1.7), draw(g, `M${nx + 1.9} ${ny}l0-8.6q.4 2.6 3.4 3.4`, 0.9, tint));
      else (disc(g, nx, ny, 2, tint, 0, 1.6), disc(g, nx + 7, ny - 1, 2, tint, 0, 1.6), draw(g, `M${nx + 1.7} ${ny}l0-8.4l7-1l0 8.4`, 1, tint));
      g.restore();
    }
  };
  /** Where they are at a moment: from the left, by three doors, and out to the right. */
  const walk = (t: number) => {
    const at0 = DOORS.map(({ x }) => x - BEFORE);
    const stops = [{ from: -4, until: 0, x: at0[0] - 90 }, ...DOORS.map((d, i) => ({ from: d.from, until: d.until, x: at0[i] })), { from: 59.6, until: 64, x: at0[2] + 170 }];
    for (let i = 0; i < stops.length - 1; i++) {
      const [a, b] = [stops[i], stops[i + 1]];
      if (t <= a.until) return { x: a.x, walks: 0 };
      if (t < b.from) {
        const u = (t - a.until) / (b.from - a.until);
        return { x: a.x + (b.x - a.x) * smooth(u), walks: Math.min(1, Math.sin(u * Math.PI) * 2.4) };
      }
    }
    return { x: stops[stops.length - 1].x, walks: 0 };
  };

  /** The first house that is drawn, and its number: every house hangs on the three with the doors. */
  const first = Math.floor((FARTHEST - DOORS[0].x + HOUSE.door) / HOUSE.w);
  const houseAt = (i: number) => DOORS[0].x - HOUSE.door + i * HOUSE.w;
  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([156, 188, 226], [34, 46, 96]), pick([246, 226, 214], [90, 74, 120]));
        stars(g, from, RIGHT, -60);
        snowfield(g, from, RIGHT, () => FOOT - 1, 2);
        for (let i = first; i < 4; i++) {
          const x = houseAt(i);
          if (x + HOUSE.w < from || x > RIGHT) continue;
          front(g, x, i);
          if (i < 0 || i > 2) door(g, x, i, 0);
        }
        // The steps of all who have gone here today.
        const q = seeded(22);
        for (let x = -880; x < RIGHT; x += 11) if (x > from) disc(g, x + q() * 4, -0.6 + (Math.round(x / 11) % 2) * 1.6, 2, light ? "rgba(168,192,226,.75)" : "rgba(84,104,152,.6)", 0, 0.8);
        // In the other street stand those who are only listening.
        for (const [x, i, s] of [[-250, 2, 44], [-268, 3, 30], [-420, 1, -43], [-520, 5, 45], [-538, 0, 32]] as const) if (x > from) somebody(g, x, -0.4, s, wool[i], { near: 0.4, step: 0.4 });
      },
      moves: (g, t, from) => {
        DOORS.forEach((d, i) => {
          const open = smooth((t - d.from - 1.4) / 1.6) * (1 - smooth((t - d.until + 1.2) / 1.4));
          const x = houseAt(i);
          if (x + HOUSE.w > from) door(g, x, i, open);
          // Light on the snow before the step.
          if (!light && open > 0) form(g, `M${d.x} -1L${d.x + HOUSE.doorW} -1L${d.x + HOUSE.doorW + 14} 3L${d.x - 14} 3Z`, shine(ink.lamp, 0.4 * open), 0);
        });
        for (let i = first; i < 4; i++) {
          const x = houseAt(i);
          if (x + HOUSE.w > from && x < RIGHT) cord(g, [x, -76], [x + HOUSE.w, -76], 4, t, { every: 9, size: 1.3, tints: CANDLES });
        }
        const { x, walks } = walk(t);
        const sings = Math.max(...DOORS.map((d) => smooth((t - d.from) / 1.4) * (1 - smooth((t - d.until + 1) / 1.2))));
        notes(g, x, t, sings);
        g.save();
        g.globalAlpha = smooth(t / 1.6) * smooth((60 - t) / 1.2);
        singers(g, x, t, walks, sings);
        g.restore();
        flakes(g, from, RIGHT, t, 6, 10);
      },
    },
  };
};
