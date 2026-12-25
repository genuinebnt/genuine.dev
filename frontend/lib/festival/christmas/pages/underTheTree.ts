import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { FARTHEST, mix } from "../../paint";
import { COLOURED } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The trunk is as thick as a house, for somebody who is as tall as a thimble. */
const TRUNK = { x: 92, w: 40 };
/** The railway round it: a long flat ring, whose far side runs behind the trunk. */
const RING = { x: 45, y: -13, wide: 108, deep: 8 };
const ROUNDS = 3;

/** Discover: under the tree on the night before, seen by a mouse. Everything is wrapped, and everything is huge. */
export const underTheTree: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, white, gift, bauble, star } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const gold = c(ink.gold, 0.98, 0.94);

  const room = (g: Pen, from: number) => {
    const G = g.createLinearGradient(0, -124, 0, 0);
    G.addColorStop(0, c(mix(ink.pine, ink.dusk, 0.3), 0.5, 0.24));
    G.addColorStop(0.75, c(pick([236, 214, 186], [120, 78, 72]), 0.86, 0.5));
    G.addColorStop(1, c(pick([222, 186, 146], [96, 62, 58]), 0.9, 0.7));
    box(g, from, -124, RIGHT - from, 124, G);
    // Far away, out of focus: the skirting board, a chair as high as a tower, the light of a door.
    box(g, from, -34, RIGHT - from, 14, c(ink.cream, 0.7, 0.24));
    for (let x = FARTHEST; x < RIGHT; x += 330) {
      if (x + 300 < from) continue;
      for (const v of [70, 104, 170, 204]) box(g, x + v, -88, 8, 66, c(ink.bark, 0.3, 0.3));
      box(g, x + 60, -96, 164, 12, c(ink.red, 0.3, 0.3));
      if (!light) glow(g, x + 268, -60, 60, ink.lamp, 0.4);
      box(g, x + 258, -110, 22, 90, light ? "rgba(255,246,224,.8)" : "rgba(255,206,128,.4)");
    }
    // The boards of the floor run towards us, and the carpet ends here.
    const F = g.createLinearGradient(0, -22, 0, 0);
    F.addColorStop(0, c(ink.wood, 0.66, 0.4));
    F.addColorStop(1, c(ink.wood, 0.94, 0.62));
    box(g, from, -22, RIGHT - from, 22, F);
    for (let x = Math.ceil((from - 60) / 40) * 40; x < RIGHT + 60; x += 40) draw(g, `M${x * 0.9 + 6}-22L${x * 1.06} 0`, 0.7, shine(ink.bark, 0.4));
    form(g, `M${from}-19L${RIGHT}-19L${RIGHT}-6Q${RIGHT - 60}-4 ${(RIGHT + from) / 2}-5T${from}-6Z`, c(ink.red, 0.72, 0.42), 0);
    for (const y of [-17.4, -7]) box(g, from, y, RIGHT - from, 0.9, shine(ink.gold, light ? 0.8 : 0.5));
    for (let x = Math.ceil(from / 5) * 5; x < RIGHT; x += 5) draw(g, `M${x} ${-5.4 + Math.sin(x * 0.013) * 0.5}l-.6 2.6`, 0.6, shine(ink.gold, light ? 0.8 : 0.55));
  };
  /** One of the lowest branches: a stem over us, and its needles hang down. */
  const branch = (g: Pen, x: number, y: number, w: number, way: number, seed: number, near: number) => {
    const q = seeded(seed);
    const at0 = (u: number) => [x + way * w * u, y + u * u * w * 0.16] as const;
    draw(g, `M${x} ${y}Q${x + way * w * 0.5} ${y + w * 0.02} ${x + way * w} ${y + w * 0.16}`, 2.4 * near, c(ink.bark, 0.86, 0.6));
    for (let i = 0; i < w * 1.5; i++) {
      const u = i / (w * 1.5);
      const [bx, by] = at0(u);
      const long = (8 + q() * 8) * (1 - u * 0.36) * near;
      const lean = way * (0.3 + q() * 0.5) + (q() - 0.5) * 0.5;
      const tint = mix(mix(ink.pine, light ? [255, 255, 255] : [10, 30, 34], q() * 0.34), [20, 40, 40], 0.2);
      draw(g, `M${bx} ${by}l${(lean * long).toFixed(1)} ${((i % 3 === 0 ? -0.34 : 0.92) * long).toFixed(1)}`, 0.8 * near, c(tint, 0.95, 0.9));
    }
  };
  const trunk = (g: Pen) => {
    const { x, w } = TRUNK;
    const G = g.createLinearGradient(x, 0, x + w, 0);
    G.addColorStop(0, c(ink.bark, 0.7, 0.4));
    G.addColorStop(0.4, c(mix(ink.bark, ink.wood, 0.5), 0.94, 0.8));
    G.addColorStop(1, c(ink.bark, 0.84, 0.46));
    form(g, `M${x + 2}-20C${x + 6}-50 ${x + 4}-90 ${x + 6}-124L${x + w - 6}-124C${x + w - 4}-90 ${x + w - 6}-50 ${x + w - 2}-20Z`, G, 0.8);
    const q = seeded(8);
    for (let i = 0; i < 26; i++) {
      const [bx, by] = [x + 7 + q() * (w - 14), -118 + q() * 90];
      draw(g, `M${bx} ${by}q${2 - q() * 4} 5 0 ${7 + q() * 8}`, 0.9, c(ink.bark, 0.96, 0.44));
    }
    // It stands in a green iron foot, with a screw in it.
    form(g, `M${x - 14}-13L${x - 5}-30L${x + w + 5}-30L${x + w + 14}-13Z`, c(ink.pine, 0.94, 0.66), 0.8);
    box(g, x - 7, -32, w + 14, 3.6, gold);
    for (const v of [6, w / 2, w - 6]) disc(g, x + v, -22, 2, gold, 0.4);
  };

  // ── Whoever lives here ──
  const mouse = (g: Pen, x: number, y: number, s: number, { step = 0, tint = ink.stone, up = 0, carries = "" as "" | "nut" | "light" | "cheese" }) => at(g, x, y, Math.abs(s) / 16, () => {
    if (s < 0) g.scale(-1, 1);
    const fur = c(mix(tint, ink.wood, 0.3), 0.95, 0.8);
    draw(g, `M-6-3C-12-2-13-8-18-${5 + up * 3}`, 1, c(ink.skin, 0.9, 0.8));
    const run = Math.sin(step) * 2;
    for (const [bx, k] of [[-3, run], [2, -run]]) draw(g, `M${bx}-2L${bx + k}-.2`, 1.5, fur);
    if (carries === "light" && !light) glow(g, 13, -9 - up * 4, 26, ink.lamp, 0.8);
    form(g, "M-7-1.4C-9-7-4-10.6 1-9.4C3-12 7.6-12.4 9.4-9.6L13-7C12-5 9-4.8 7-5C6-2.4 5-1 4-1Z", fur, 0.5);
    disc(g, 3.4, -11.6, 2.5, fur, 0.45);
    disc(g, 3.4, -11.6, 1.3, c(ink.skin, 0.95, 0.85), 0);
    disc(g, 8.6, -8.9, 0.6, "#15131b", 0);
    disc(g, 13, -7, 0.75, c(ink.red, 0.8, 0.8), 0.2);
    draw(g, "M11-6.4l3 1.4M11-6.8l3.6 .2", 0.25);
    draw(g, `M4-5L10 ${-4.6 - up * 4}`, 1.3, fur);
    if (carries === "nut") (disc(g, 12, -4 - up * 4, 3.4, c(ink.wood, 0.95, 0.86), 0.45), draw(g, `M9-${4.8 + up * 4}q3-2.4 6 0`, 1.4, c(ink.bark, 0.95, 0.8)));
    if (carries === "cheese") form(g, `M8-${2 + up * 4}L18-${2 + up * 4}L17-${7 + up * 4}L8-${5 + up * 4}Z`, c([246, 206, 90], 0.96, 0.92), 0.45);
    if (carries === "light") (draw(g, `M10-${5 + up * 4}L13-${13 + up * 4}`, 0.8), plate(g, 11, -11 - up * 4, 4.4, 5.4, 0.8, light ? c(ink.cream) : "rgb(255,226,150)", 0.5));
  });
  const nutcracker = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    for (const v of [-1, 1]) (box(g, v * 6 - 4.4, -26, 8.8, 26, c(ink.blue, 0.92, 0.7)), plate(g, v * 6 - 5.4, -5, 11, 5, 1.6, c(ink.line, 0.94, 0.3), 0.5));
    plate(g, -13, -58, 26, 34, 3, c(ink.red, 0.95, 0.76), 0.7);
    for (const y0 of [-52, -45, -38]) (draw(g, `M-9 ${y0}L9 ${y0}`, 1.4, gold), disc(g, 0, y0, 1.7, gold, 0.3));
    box(g, -13, -31, 26, 4, c(ink.line, 0.94, 0.3));
    for (const v of [-1, 1]) (plate(g, v * 17 - 4, -57, 8, 28, 3, c(ink.red, 0.88, 0.66), 0.6), disc(g, v * 17, -28, 3.6, c(ink.skin, 0.95, 0.9), 0.4), plate(g, v * 17 - 6, -60, 12, 5, 2, gold, 0.4));
    plate(g, -10, -78, 20, 21, 4, c(ink.skin, 0.96, 0.92), 0.6);
    for (const v of [-4.4, 4.4]) (disc(g, v, -71, 2, "#fff", 0.35), disc(g, v + 0.5, -71, 0.9, "#15131b", 0), draw(g, `M${v - 2.4}-74.6L${v + 2.4}-74.2`, 1.1, c(ink.line, 0.94, 0.3)));
    box(g, -6, -65.4, 12, 4.4, "#fff");
    for (let v = -4; v < 6; v += 2) draw(g, `M${v}-65.4l0 4.4`, 0.3);
    form(g, "M-8-61C-6-52 6-52 8-61Z", white, 0.5);
    draw(g, "M-6-67Q0-64.6 6-67", 2, white);
    plate(g, -11, -97, 22, 20, 2, c(ink.line, 0.95, 0.3), 0.7);
    box(g, -11, -81, 22, 3, gold);
    star(g, 0, -89, 4, gold);
  });

  // ── The railway ──
  const onRing = (a: number) => [RING.x + Math.cos(a) * RING.wide, RING.y + Math.sin(a) * RING.deep] as const;
  const track = (g: Pen, far: boolean) => {
    for (let i = 0; i < 84; i++) {
      const a = (i / 84) * TAU;
      if (Math.sin(a) < 0 !== far) continue;
      const [x, y] = onRing(a);
      const k = 1 + Math.sin(a) * 0.2;
      draw(g, `M${x - 2.6 * Math.cos(a) * k - 0.6} ${y - 1.4 * k}l${1.2 + 4 * Math.cos(a) * k} ${2.8 * k}`, 1.3 * k, c(ink.wood, 0.94, 0.7));
    }
    for (const r of [-1, 1.2]) {
      g.beginPath();
      g.ellipse(RING.x, RING.y + r * 0.6, RING.wide + r * 2, RING.deep + r * 0.7, 0, far ? Math.PI : 0, far ? TAU : Math.PI);
      g.strokeStyle = c(ink.stone, 1, 0.84);
      g.lineWidth = 0.9;
      g.stroke();
    }
  };
  const car = (g: Pen, i: number, a: number, t: number) => {
    const [x, y] = onRing(a);
    const k = 1 + Math.sin(a) * 0.2;
    // Seen from the end at both ends of the ring, a carriage is short.
    const long = Math.max(0.36, Math.abs(Math.sin(a)));
    at(g, x, y - 1, k, () => {
      g.scale((Math.sin(a) > 0 ? -1 : 1) * long, 1);
      if (i === 0) {
        if (!light) glow(g, 18, -9, 24, ink.lamp, 0.8);
        plate(g, -13, -21, 11, 17, 1, c(ink.red, 0.95, 0.8), 0.6);
        box(g, -11, -18.6, 7, 6, light ? "rgb(214,232,246)" : "rgb(255,214,136)");
        plate(g, -15, -23, 15, 3, 1, c(ink.line, 0.94, 0.34), 0.5);
        plate(g, -3, -15, 18, 11, 4.4, c(ink.pine, 0.95, 0.78), 0.6);
        for (const v of [1, 9]) box(g, v, -15, 1.6, 11, gold);
        form(g, "M8-15L6.6-22L12.4-22L11-15Z", c(ink.line, 0.94, 0.34), 0.5);
        disc(g, 4, -16, 1.9, gold, 0.4);
        form(g, "M14-5L20-1L12-1Z", c(ink.red, 0.95, 0.8), 0.45);
        disc(g, 15.4, -10, 1.7, "rgb(255,236,170)", 0.4);
        for (const v of [-9, 0, 8]) (disc(g, v, -3.4, 3.4, c(ink.red, 0.95, 0.8), 0.55), disc(g, v, -3.4, 1.1, gold, 0), draw(g, `M${v} -3.4l${(Math.cos(t * TAU) * 2.8).toFixed(2)} ${(Math.sin(t * TAU) * 2.8).toFixed(2)}`, 0.7, gold));
      } else {
        plate(g, -11, -11, 22, 8, 1, c([ink.blue, ink.gold, ink.plum][(i - 1) % 3], 0.95, 0.8), 0.6);
        if (i === 1) for (const [v, r] of [[-6, 3.4], [1, 3.8], [7, 3]]) disc(g, v, -12, r, c([ink.red, ink.gold, ink.pine][Math.round(v + 6) % 3], 0.96, 0.88), 0.4);
        else if (i === 2) (gift(g, -9, -10, 9, 8, ink.red, ink.gold), gift(g, 1, -10, 8, 10, ink.pine, ink.cloth));
        else mouse(g, -1, -9, 15, { tint: ink.cream, up: 0.6, carries: "light" });
        for (const v of [-6.6, 6.6]) (disc(g, v, -2.4, 2.5, c(ink.line, 0.94, 0.4), 0.5), disc(g, v, -2.4, 0.9, gold, 0));
      }
    });
  };
  const train = (g: Pen, t: number, far: boolean) => {
    const a0 = -(t / 60) * TAU * ROUNDS + 1.1;
    const cars = [0, 1, 2, 3].map((i) => {
      // Further apart in angle where the ring is seen from the end.
      const a = a0 + i * 0.26;
      return { i, a };
    });
    for (const { i, a } of cars.sort((p, q) => Math.sin(p.a) - Math.sin(q.a))) if (Math.sin(a) < 0 === far) car(g, i, a, t);
  };

  const GIFTS: readonly (readonly [x: number, y: number, w: number, h: number, paper: Rgb, ribbon: Rgb])[] = [
    [-150, -14, 62, 54, ink.red, ink.gold], [-196, -13, 42, 36, ink.pine, ink.cloth], [-104, -15, 34, 74, ink.blue, ink.red], [156, -16, 50, 60, ink.plum, ink.gold], [196, -14, 48, 38, ink.gold, ink.red],
    [-330, -14, 70, 46, ink.gold, ink.pine], [-272, -13, 46, 64, ink.plum, ink.cloth], [-404, -13, 54, 70, ink.red, ink.cloth], [-560, -14, 84, 52, ink.blue, ink.gold], [-486, -13, 40, 38, ink.pine, ink.red], [-640, -13, 60, 66, ink.gold, ink.red], [-720, -14, 58, 44, ink.plum, ink.gold],
  ];

  return {
    beside: {
      view: (g, from) => {
        room(g, from);
        track(g, true);
        for (const [x, y, w, h, paper, ribbon] of GIFTS) {
          if (x + w < from) continue;
          g.fillStyle = "rgba(20,12,24,.28)";
          g.beginPath();
          g.ellipse(x + w / 2 + 4, y, w * 0.6, 3, 0, 0, TAU);
          g.fill();
          gift(g, x, y, w, h, paper, ribbon);
          const q = seeded(Math.abs(x));
          for (let i = 0; i < 12; i++) {
            const [sx, sy] = [x + 4 + q() * (w - 8), y - 4 - q() * (h - 8)];
            if (Math.abs(sx - x - w * 0.48) > w * 0.1 && Math.abs(sy - (y - h * 0.57)) > w * 0.1) star(g, sx, sy, 1.7, shine(ribbon, 0.5), q(), 0);
          }
        }
        // A label that says for whom, and something with a handle that cannot be hidden by paper.
        at(g, -92, -58, 1, () => (draw(g, "M0-8L6 0", 0.6), form(g, "M2 0L22-3L24 9L4 12Z", c(ink.cream, 0.98, 0.9), 0.5), label(g, "for you", 13, 4.6, 5.4, "rgb(90,56,44)", "italic 700 {} ui-serif, Georgia, serif")), 0.05);
        if (from < -430) nutcracker(g, -446, -12, 0.92);
        if (from < -760) nutcracker(g, -780, -12, 0.92);
      },
      moves: (g, t, from) => {
        train(g, t, true);
        trunk(g);
        // Sway of what hangs over them. The branches are the front of everything.
        const sway = (i: number) => Math.sin((t / 60) * TAU * (5 + (i % 3)) + i * 1.8);
        for (const [x, y, w, way, seed] of [[118, -118, 118, 1, 3], [106, -116, 150, -1, 5], [-60, -121, 140, -1, 9], [-190, -122, 150, -1, 14], [-330, -120, 150, -1, 17], [-480, -122, 160, -1, 21], [-640, -121, 170, -1, 25]] as const) if (x > from) branch(g, x, y, w, way, seed, 1);
        const BALLS: readonly (readonly [x: number, y: number, r: number, tint: Rgb])[] = [[52, -112, 15, ink.red], [2, -104, 11, ink.gold], [-52, -112, 13, ink.blue], [176, -106, 12, ink.gold], [212, -98, 9, ink.red], [-240, -106, 14, ink.red], [-296, -110, 10, ink.gold], [-376, -108, 13, ink.pine], [-520, -108, 15, ink.gold], [-600, -110, 11, ink.red], [-690, -108, 13, ink.blue]];
        BALLS.forEach(([x, y, r, tint], i) => x > from && bauble(g, x, y, r, tint, 7, sway(i) * 0.035));
        const bulb = (i: number) => [206 - i * 27, -104 + Math.sin(i * 2.1) * 7] as const;
        for (let i = 0; i < 26; i++) {
          const [x, y] = bulb(i);
          const [x2, y2] = bulb(i + 1);
          if (x < from) break;
          draw(g, `M${x} ${y - 2.6}Q${(x + x2) / 2} ${Math.max(y, y2) + 5} ${x2} ${y2 - 2.6}`, 0.8, c(ink.pine, 0.95, 0.6));
          const bright = 0.45 + 0.55 * Math.sin((t / 60) * TAU * (10 + (i % 4) * 3) + i * 1.7) ** 2;
          if (!light) glow(g, x, y, 16, COLOURED[i % 4], 0.6 * bright);
          disc(g, x, y, 2, shine(mix(COLOURED[i % 4], [255, 255, 255], bright * 0.4), 1), 0.3, 2.8);
        }
        track(g, false);
        train(g, t, false);
        // Two of them have been sent to look, one with the light. The others already have something.
        const u = (t / 60) % 1;
        const seen = smooth(u * 14) * smooth((1 - u) * 14);
        g.save();
        g.globalAlpha = seen;
        const x = -190 + u * 380;
        mouse(g, x, -0.6, 19, { step: t * 2 * TAU, tint: ink.stone, carries: "light", up: 0.4 });
        mouse(g, x - 32, -0.4, 16, { step: t * 2 * TAU + 2, tint: ink.wood });
        mouse(g, x - 58, -0.8, 13, { step: t * 2 * TAU + 4, tint: ink.cream, carries: "cheese" });
        g.restore();
        mouse(g, -88, -89 + 0.4 * sway(2), 15, { tint: ink.cream, up: 0.5 + 0.3 * sway(1), carries: "nut" });
        if (from < -240) mouse(g, -248, -77.6, -15, { tint: ink.stone, up: 0.4 + 0.3 * sway(4), carries: "cheese" });
        // A needle comes down now and then.
        const q = seeded(19);
        for (let i = 0; i < 16; i++) {
          const [x0, k] = [RIGHT - q() * 460, q()];
          const v = (k + (t / 60) * (3 + Math.floor(q() * 4))) % 1;
          if (x0 > from) at(g, x0 + Math.sin(v * 9 + i) * 5, -96 + v * 90, 1, () => draw(g, "M-2.6 0L2.6 0", 0.8, c(ink.pine, 0.95, 0.9)), v * 8 + i);
        }
      },
    },
  };
};
