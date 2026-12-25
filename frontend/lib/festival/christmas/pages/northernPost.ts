import type { MakeOwnPage } from "../../costume";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix } from "../../paint";
import { CANDLES } from "../../props";
import { RIGHT } from "../../vista";
import { festive } from "./brush";

/** The tower with the pigeon holes, and the chute that winds down from its loft. */
const TOWER = { x: 108, w: 60 };
const CHUTE = { x: 84, top: -92, foot: -17, turns: 2.5, wide: 17 };
/** The mail leaves on a sledge behind six dogs, once a minute. */
const LEAVES = { at: 20, takes: 26 };

/** Follow: the post office at the very top of the world. Every letter that is on its way comes through here. */
export const northernPost: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, somebody, elf, wool, fir, white, window, snowOn, snowfield, land, flakes, cord, lampPost, steam } = festive(look);
  const { form, draw, disc, plate, at, label } = pens;
  const wood = (k: number, tint: Rgb = ink.wood) => c(tint, k, k * 0.74);
  const gold = c(ink.gold, 0.98, 0.94);

  const envelope = (g: Pen, x: number, y: number, s: number, turn: number, i = 0) => at(g, x, y, s, () => {
    plate(g, -4.4, -3, 8.8, 6, 0.4, c([ink.cream, mix(ink.blue, [255, 255, 255], 0.6), mix(ink.red, [255, 255, 255], 0.7)][i % 3], 1, 0.92), 0.4);
    draw(g, "M-4.4-3L0 .6L4.4-3", 0.45);
    disc(g, 0, 0.4, 1, c(ink.red, 0.96, 0.9), 0);
  }, turn);
  const sack = (g: Pen, x: number, y: number, s: number, full = true) => at(g, x, y, s, () => {
    form(g, "M-9 0C-12-7-9-15-5-18L5-18C9-15 12-7 9 0Z", c(mix(ink.wood, ink.cream, 0.5), 0.95, 0.72), 0.6);
    draw(g, "M-6-16L6-16", 1.3, c(ink.red, 0.95, 0.86));
    if (full) [[-3, -20, -0.4], [2, -21, 0.3], [5, -18.6, 0.9]].forEach(([a, b, r], i) => envelope(g, a, b, 0.7, r, i));
  });
  const letterBox = (g: Pen, x: number, y: number, s: number) => at(g, x, y, s, () => {
    form(g, "M-6 0L-6-20C-6-27 6-27 6-20L6 0Z", c(ink.red, 0.95, 0.78), 0.6);
    box(g, -3.6, -19, 7.2, 1.6, c(ink.line, 0.95, 0.2));
    plate(g, -3, -14, 6, 5, 0.4, c(ink.cream, 0.98, 0.9), 0.3);
    plate(g, -7, -2.4, 14, 2.8, 0.6, c(ink.line, 0.9, 0.34), 0.4);
    snowOn(g, "M-5.4-22.4C-3-26 3-26 5.4-22.4", 2.4);
  });

  // ── The office ──
  const tower = (g: Pen) => {
    const { x, w } = TOWER;
    const m = x + w / 2;
    form(g, `M${x} 0L${x + 2} -84L${x + w - 2} -84L${x + w} 0Z`, c(ink.red, 0.9, 0.62), 0.8);
    for (let y = -78; y < -2; y += 6.4) draw(g, `M${x + 1} ${y}L${x + w - 1} ${y}`, 0.4, shine([30, 10, 16], 0.22));
    for (const v of [x, x + w - 3]) box(g, v, -84, 3, 84, c(ink.cream, 0.98, 0.7));
    form(g, `M${x - 9} -82L${m} -119L${x + w + 9} -82Z`, wood(0.9, ink.bark), 0.7);
    snowOn(g, `M${x - 8} -82.6L${m} -119L${x + w + 8} -82.6`, 5);
    // One hole for each corner of the world, and an owl in the topmost.
    for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) {
      const [hx, hy] = [x + 9 + i * 9, -74 + r * 9.4];
      plate(g, hx, hy, 7.4, 7.4, 0.6, c(ink.bark, 0.9, 0.3), 0.4);
      if ((i * 3 + r * 5) % 7 > 1) envelope(g, hx + 3.7, hy + 4.6, 0.66, 0, i + r);
    }
    disc(g, m, -97, 6.4, light ? "rgb(255,236,190)" : "rgb(255,214,136)", 0.6);
    form(g, `M${m - 3.4} -92.6C${m - 5} -98 ${m - 3.6} -101 ${m - 3} -102L${m - 1} -100.6L${m + 1} -100.6L${m + 3} -102C${m + 3.6} -101 ${m + 5} -98 ${m + 3.4} -92.6Z`, wood(0.95, ink.bark), 0.4);
    for (const v of [-1.5, 1.5]) (disc(g, m + v, -98, 1.3, "#fff", 0.2), disc(g, m + v, -98, 0.6, "#15131b", 0));
    plate(g, x + 5, -44, w - 10, 10, 1, c(ink.cream, 0.98, 0.84), 0.6);
    label(g, "NORTH POLE", m, -38.8, 6.6, "rgb(120,34,42)", "800 {} ui-serif, Georgia, serif");
    window(g, x + 8, -28, 13, 14);
    window(g, x + w - 21, -28, 13, 14);
    for (const v of [x + 14.5, x + w - 14.5]) draw(g, `M${v} -28l0 14m-6.5-7l13 0`, 0.7, c(ink.cream, 0.98, 0.7));
    form(g, `M${m - 7} 0L${m - 7} -17C${m - 7} -25 ${m + 7} -25 ${m + 7} -17L${m + 7} 0Z`, c(ink.pine, 0.94, 0.68), 0.6);
    disc(g, m + 4, -9, 1, gold, 0.3);
    for (const v of [x + 14.5, x + w - 14.5]) snowOn(g, `M${v - 8} -13.4L${v + 8} -13.4`, 1.8);
    if (!light) glow(g, m, -26, 20, ink.lamp, 0.4);
  };
  /** The hall beside it, open to the front, with the counters where the letters are sorted. */
  const hall = (g: Pen) => {
    box(g, -62, -46, 172, 46, c(mix(ink.wood, ink.gold, 0.3), 0.5, 0.5));
    if (!light) for (const x of [-30, 20, 60]) glow(g, x, -26, 46, ink.lamp, 0.4);
    for (let i = 0; i < 9; i++) for (let r = 0; r < 3; r++) if (i < 6) {
      const [hx, hy] = [-56 + i * 13, -42 + r * 7.4];
      plate(g, hx, hy, 11.6, 6.4, 0.4, c(ink.bark, 0.8, 0.36), 0.35);
      for (let k = 0; k < (i * 5 + r * 3) % 4; k++) box(g, hx + 1.4 + k * 2.6, hy + 1.6, 1.8, 4.6, c([ink.cream, ink.blue, ink.red][(k + i) % 3], 0.95, 0.84));
    }
    for (const x of [-64, -8, 48, 104]) box(g, x, -48, 4, 48, wood(1, ink.bark));
    box(g, -68, -50, 182, 4, wood(1, ink.bark));
    form(g, "M-74-48L-60-66L108-66L114-48Z", wood(0.84, ink.bark), 0.6);
    form(g, "M-75-48L-60-67.4L108-67.4L113-48Q92-55 74-51T36-53T-4-50T-44-53T-75-48Z", white, 0);
    plate(g, -52, -15, 96, 3.4, 0.8, wood(1), 0.5);
    for (const x of [-50, 38]) box(g, x, -12, 3.4, 12, wood(0.9));
    [[-44, 0], [-36, 1], [-28, 2], [-6, 1], [2, 0], [28, 2]].forEach(([x, i]) => [0, 1, 2].forEach((k) => envelope(g, x + k * 0.6, -17 - k * 1.6, 0.9, 0, i + k)));
  };
  const chute = (g: Pen, front: boolean) => {
    const { x, top, foot, turns, wide } = CHUTE;
    const n = turns * 24;
    for (let i = 0; i < n; i++) {
      const [a, b] = [i / 24, (i + 1) / 24].map((v) => v * TAU);
      if (Math.sin((a + b) / 2) > 0 !== front) continue;
      const y = (v: number) => top + ((foot - top) * v) / (turns * TAU);
      const [x1, x2] = [x + Math.cos(a) * wide, x + Math.cos(b) * wide];
      const deep = (v: number) => Math.sin(v) * 4;
      form(g, `M${x1} ${y(a) + deep(a)}L${x2} ${y(b) + deep(b)}L${x2} ${y(b) + deep(b) + 4.4}L${x1} ${y(a) + deep(a) + 4.4}Z`, c(front ? ink.blue : mix(ink.blue, ink.line, 0.4), front ? 0.95 : 0.8, front ? 0.8 : 0.5), 0);
      draw(g, `M${x1} ${y(a) + deep(a)}L${x2} ${y(b) + deep(b)}`, 0.8, c(ink.cream, 0.95, front ? 0.84 : 0.5));
    }
  };

  // ── What brings and takes it ──
  const dog = (g: Pen, x: number, y: number, s: number, step: number, tint: Rgb) => at(g, x, y, s, () => {
    const fur = c(tint, 0.94, 0.8);
    const run = Math.sin(step) * 3.4;
    for (const [bx, k] of [[-5, run], [-4, -run], [4, -run], [5, run]]) draw(g, `M${bx}-5L${bx + k * 0.5}-2.6L${bx + k}-.2`, 1.3, fur);
    draw(g, "M-7-8C-11-11-8-14-5.6-11.6", 2.2, fur);
    form(g, "M-7.4-8C-6-10.4 2-10.6 5-10.4L7.4-14.6L8.6-12.4L10-14.2L10.6-11.4L14-9.6C13.4-8.2 11-8 9.4-7.6C8.6-5 6.4-4 4-4L-5-4.4C-7-4.8-7.8-6.4-7.4-8Z", fur, 0.5);
    form(g, "M9-8.6L14-9.6C13.4-8.2 11-8 9.4-7.6ZM-3-4.2L4-4C6-4 7.6-5 8.6-6.6C4-5-1-5.4-3-4.2Z", white, 0);
    disc(g, 13.8, -9.6, 0.6, "#15131b", 0);
    draw(g, "M3-10.4L5.4-4.2M-7-7.4L3-7.6", 1, c(ink.red, 0.96, 0.88));
  });
  const team = (g: Pen, x: number, t: number) => {
    const step = t * 2 * TAU;
    draw(g, `M${x + 22} -4L${x + 118} -6.4`, 0.7, c(ink.red, 0.9, 0.8));
    for (let i = 0; i < 6; i++) {
      const [row, side] = [Math.floor(i / 2), i % 2];
      dog(g, x + 46 + row * 27 + side * 5, 1.6 - side * 2.2 + Math.abs(Math.sin(step + i * 1.3)) * -1.2, side ? 0.86 : 0.94, step + i * 1.3, [ink.stone, ink.cloth, ink.wood][row]);
    }
    draw(g, `M${x - 26} 0L${x + 20} 0q5-.6 5-6`, 1.4, wood(1, ink.bark));
    for (const v of [-18, 10]) draw(g, `M${x + v} 0l0-5`, 1.1, wood(1, ink.bark));
    plate(g, x - 22, -7, 42, 3, 1, wood(1), 0.5);
    draw(g, `M${x - 21}-6L${x - 27}-22l-3 0`, 1.3, wood(1, ink.bark));
    [[-13, 1], [-1, 1.06], [11, 0.92]].forEach(([v, s]) => sack(g, x + v, -6.6, s));
    somebody(g, x - 29, -0.6, 19, wool[0], { near: 1.1, far: 0.9, lean: 0.02 });
  };
  /** The lights in the sky, behind the tower. Broad rays that lie over each other, so that no edge of one is seen. */
  const aurora = (g: Pen, from: number, t: number) => {
    if (light) return;
    const wave = (x: number, k: number) => -92 + k * 13 + Math.sin(x * 0.014 + k * 1.7 + (t / 60) * TAU * 2) * 9 + Math.sin(x * 0.031 + k - (t / 60) * TAU * 3) * 4;
    const roof = TOWER.x + TOWER.w / 2;
    g.save();
    g.beginPath();
    g.rect(from, -126, RIGHT - from, 126);
    g.moveTo(TOWER.x - 11, -79);
    g.lineTo(roof, -122);
    g.lineTo(TOWER.x + TOWER.w + 11, -79);
    g.lineTo(TOWER.x + TOWER.w, 0);
    g.lineTo(TOWER.x, 0);
    g.closePath();
    g.clip("evenodd");
    for (let k = 0; k < 2; k++)
      for (let x = Math.floor(from / 6) * 6; x < RIGHT; x += 6) {
        const y = wave(x, k);
        const high = 26 + 9 * Math.sin(x * 0.05 + k * 2 + (t / 60) * TAU * 4);
        const G = g.createLinearGradient(0, y - high, 0, y + 5);
        const tint: Rgb = k ? [120, 130, 240] : [84, 232, 168];
        const strong = 0.07 + 0.04 * Math.sin(x * 0.09 + k * 3 - (t / 60) * TAU * 5);
        G.addColorStop(0, shine(tint, 0));
        G.addColorStop(0.75, shine(tint, strong));
        G.addColorStop(1, shine(tint, 0));
        box(g, x - 12, y - high, 24, high + 5, G);
      }
    g.restore();
  };
  const ground = (x: number) => -1 - Math.sin(x * 0.02) * 0.6;

  return {
    beside: {
      view: (g, from) => {
        sky(g, from, RIGHT, pick([146, 192, 234], [16, 24, 62]), pick([240, 244, 250], [40, 70, 118]));
        stars(g, from, RIGHT, -40);
        // Ice, as far as anybody has gone.
        const q = seeded(17);
        for (let x = -900; x < RIGHT; ) {
          const [w, h] = [40 + q() * 60, 12 + q() * 26];
          if (x + w > from) (form(g, `M${x} -8L${x + w * 0.24} ${-8 - h * 0.8}L${x + w * 0.4} ${-8 - h * 0.6}L${x + w * 0.62} ${-8 - h}L${x + w} -8Z`, light ? "rgb(206,226,244)" : "rgb(62,86,138)", 0), form(g, `M${x + w * 0.62} ${-8 - h}L${x + w} -8L${x + w * 0.56} -8Z`, light ? "rgb(184,210,236)" : "rgb(46,66,114)", 0));
          x += w * 0.8;
        }
        land(g, from, RIGHT, (x) => -11 - Math.sin(x * 0.016) * 3, 0, light ? "rgb(226,236,248)" : "rgb(84,106,156)");
        // Igloos for the night shift, further off.
        for (const [x, s] of [[-236, 1], [-420, 0.86], [-640, 1.04]] as const) if (x > from) at(g, x, -5, s, () => {
          form(g, "M-24 0C-24-28 24-28 24 0Z", white, 0.6);
          for (const [y, k] of [[-7, 22.6], [-13.6, 18]]) draw(g, `M${-k} ${y}Q0 ${y - 3} ${k} ${y}`, 0.5, shine(ink.shade, light ? 1 : 0.6));
          for (const v of [-15, -5, 5, 15]) draw(g, `M${v} -1l0-6m${v < 0 ? 4 : -4}-1l0-6`, 0.5, shine(ink.shade, light ? 1 : 0.6));
          form(g, "M14 0L14-9C14-15 28-15 28-9L28 0Z", white, 0.6);
          if (!light) glow(g, 21, -5, 14, ink.lamp, 0.6);
          form(g, "M16.6 0L16.6-7.6C16.6-12 25.4-12 25.4-7.6L25.4 0Z", light ? "rgb(150,180,214)" : "rgb(255,204,120)", 0.4);
        });
        for (const [x, h] of [[-86, 34], [-104, 46], [-300, 40], [-322, 30], [-500, 44], [-524, 34], [-720, 40], [186, 38], [220, 46]] as const) if (x > from) fir(g, seeded(Math.abs(x)), x, -3, h, pick(0.7, 0.46));
        hall(g);
        tower(g);
        snowfield(g, from, RIGHT, ground, 2);
        // The pole itself, striped, with the sign to everywhere.
        at(g, -150, -1, 1, () => {
          draw(g, "M0 0L0-58", 4.6);
          draw(g, "M0 0L0-58", 3.6, "#fff");
          g.save();
          g.setLineDash([4, 4]);
          draw(g, "M0 0L0-58", 3.6, c(ink.red, 0.96, 0.86));
          g.restore();
          disc(g, 0, -61, 4, gold, 0.6);
          ([["ROME", -48, 1], ["LIMA", -39, -1], ["OSLO", -30, 1]] as const).forEach(([words, y, way]) => {
            form(g, `M0 ${y - 3.6}L${way * 25} ${y - 3.6}L${way * 30} ${y}L${way * 25} ${y + 3.6}L0 ${y + 3.6}Z`, wood(1, mix(ink.wood, ink.cream, 0.5)), 0.5);
            label(g, words, way * 13, y + 0.2, 5, "rgb(84,50,34)", "800 {} ui-serif, Georgia, serif");
          });
        });
        letterBox(g, 58, 0, 0.92);
        for (const x of [-350, -560]) if (x > from) letterBox(g, x, 0, 1);
        for (const x of [-196, -390, -590]) if (x > from) lampPost(g, x, -0.6, 34);
        sack(g, 112, -0.4, 0.9);
        sack(g, 182, -0.4, 1.1);
        sack(g, 198, 0.2, 0.96);
        const small = 16;
        somebody(g, -20, 0, small, elf(1), { near: 1, far: 0.8 });
        somebody(g, 14, 0, -small, elf(2), { near: 1.1, far: 0.9 });
        somebody(g, 170, 0, small, elf(3), { near: 1, far: 0.7, lean: 0.03 });
        // Penguins would be at the other end of the world. This is a bear, and it has a letter too.
        if (from < -260) at(g, -270, 0, 1, () => {
          const fur = light ? "rgb(252,248,238)" : "rgb(214,220,230)";
          form(g, "M-22-20C-20-30 0-29 10-28C14-33 20-34 24-31L32-26C32-22 28-21 24-21C21-17 18-14 17-12L17 0L10 0L9-10L-8-10L-10 0L-17 0L-19-10C-22-13-23-16-22-20Z", fur, 0.7);
          disc(g, 16, -33, 2.2, fur, 0.5);
          for (const [x, y, r] of [[24, -28.4, 0.8], [31.6, -26, 1.2]]) disc(g, x, y, r, "#15131b", 0);
          draw(g, "M12-24Q18-20 22-22", 2.6, c(ink.red, 0.95, 0.86));
          envelope(g, 33, -20.6, 0.9, 0.2, 1);
        });
        for (const [x, i] of [[-338, 0], [-440, 2], [-546, 3]] as const) if (x > from) somebody(g, x, 0, i === 0 ? -small : small, elf(i), { near: 1.1, step: 0.3 });
      },
      moves: (g, t, from) => {
        aurora(g, from, t);
        const { x, top, foot, turns, wide } = CHUTE;
        steam(g, 96, -68, 16, t, 10, 1, 0.4);
        chute(g, false);
        // Letters go down it without end, and into the sack.
        const down = (i: number, front: boolean) => {
          const u = ((t / 60) * 6 + i / 14) % 1;
          const a = u * turns * TAU;
          if (Math.sin(a) > 0 !== front) return;
          envelope(g, x + Math.cos(a) * wide, top + (foot - top) * u + Math.sin(a) * 4 - 2, 0.94, Math.cos(a) * 0.5 + 0.2, i);
        };
        for (let i = 0; i < 14; i++) down(i, false);
        draw(g, `M${x} ${top - 6}L${x} -1`, 3.4, wood(1, ink.bark));
        chute(g, true);
        for (let i = 0; i < 14; i++) down(i, true);
        sack(g, x + wide + 1, -0.2, 0.86);
        // One of them throws, one of them catches.
        const v = ((t / 60) * 30) % 1;
        const [a, b] = [-20 + 7, 14 - 7];
        envelope(g, a + (b - a) * v, -16 - Math.sin(v * Math.PI) * 9, 0.9, v * TAU, Math.floor(t / 2) % 3);
        cord(g, [-66, -46], [-10, -46], 4, t, { every: 6, tints: CANDLES });
        cord(g, [-10, -46], [50, -46], 4, t, { every: 6, tints: CANDLES });
        cord(g, [-196, -33], [-74, -48], 10, t, { tints: CANDLES });
        if (from < -400) (cord(g, [-390, -33], [-196, -33], 5, t, { tints: CANDLES }), cord(g, [-590, -33], [-390, -33], 5, t, { tints: CANDLES }));
        // The sledge stands loaded, then it leaves.
        const u = (t - LEAVES.at) / LEAVES.takes;
        const go = -132 + 420 * Math.max(0, u) ** 1.7;
        if (u < 1) {
          team(g, go, u > 0 ? t : 0);
        } else if (t > 50) {
          g.save();
          g.globalAlpha = smooth((t - 50) / 3);
          team(g, -420 + 288 * smooth((t - 50) / 10), t);
          g.restore();
        }
        flakes(g, from, RIGHT, t, 4, 40);
      },
    },
  };
};
