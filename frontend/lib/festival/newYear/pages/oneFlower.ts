import type { MakeOwnPage } from "../../costume";
import { folk, handOf, type Clothes, type Pose } from "../../folk";
import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../../look";
import { mix, paints } from "../../paint";
import { RIGHT } from "../../vista";
import { midnight } from "./brush";

const GROUND = -4;
/** The sheet on its board, and the round thing that is drawn on it. */
const SHEET = { x: -46, y: -111, w: 134, h: 96 };
const HEART = { x: 6, y: -59, r: 34 };
/** Its stars, layer in layer: how far from the middle they lie, and how many. Outside the same ones open. */
const LAYERS = [{ r: 9.5, n: 7, name: "GOLD" }, { r: 19.5, n: 14, name: "ROSE" }, { r: 29.5, n: 20, name: "GREEN" }] as const;
/** The high window, and the place of the flower in it. */
const PANE = { x: 108, y: -116, w: 104, h: 112 };
const SKY = { x: 158, y: -76, r: 52 };
const ROCKET = { x: 134, y: -11 };
/** The minute begins with the match: the sheet is full, and now everybody wants to see whether it is true. */
const STARTS = 26;
/** Seconds: the round line, the cup under it, three layers of stars, a match, up, and a new sheet. */
const DAY = { round: 0.6, cup: 6, stars: 8.6, each: 0.36, match: 25.6, spark: 27, up: 31.4, opens: 33.4, late: 0.7, falls: 42, rolls: 51, fetches: 55.6, takes: 56.8, stands: 59.2, home: 3.2, out: 21.6, back: 27.8 };
/** The star of each ring to which its name belongs. */
const SHOWN = [1, 3, 5] as const;
const COUNT = LAYERS.reduce((sum, { n }) => sum + n, 0);

/** Topic: one firework, looked at closely. What lies in it in rings, star by star, is what will stand in the sky. */
export const oneFlower: MakeOwnPage = (look) => {
  const { light, ink, pick, c, shine, box, pens, sky, stars, somebody, pool, words } = midnight(look);
  const { form, draw, disc, plate, at, inside } = pens;
  const TINTS: readonly Rgb[] = [ink.gold, ink.rose, ink.mint];
  /** Somebody who is nothing but the light of one ring, line and all. */
  const LIT = TINTS.map((tint) => {
    const all = mix(tint, [255, 255, 255], 0.35);
    return { all, somebody: folk(paints(look, all), { line: all, skin: all, glass: all }).somebody };
  });
  const chalk = (alpha: number) => shine(pick([255, 255, 255], [214, 228, 255]), alpha);
  const wood = (k = 1) => c(ink.wood, 0.92 * k, 0.6 * k);
  const master = { coat: ink.cream, legs: ink.iron, hair: [176, 178, 188] as Rgb, hat: "bun", apron: ink.plum, skirt: true } as const;
  const child = { coat: ink.mint, legs: ink.black, hair: [66, 46, 40] as Rgb, hat: "party", hatInk: ink.gold, apron: ink.cream } as const;
  /** Every star of it, in the order in which they are laid. */
  const STARS = LAYERS.flatMap(({ r, n }, layer) => Array.from({ length: n }, (_, i) => {
    const a = (i / n) * TAU - TAU / 4 + layer * 0.2;
    return { layer, x: Math.cos(a) * r, y: Math.sin(a) * r };
  }));
  const star = (g: Pen, x: number, y: number, r: number, tint: Rgb, k = 1) => {
    disc(g, x, y, r, c(tint, 0.98 * k, 0.94 * k), 0.4);
    disc(g, x - r * 0.3, y - r * 0.3, r * 0.3, shine([255, 255, 255], 0.75 * k), 0);
  };
  /** What a firework looks like before it is one: small sheets for all the walls. */
  const sketch = (g: Pen, x: number, y: number, kind: number) => {
    plate(g, x, y, 34, 40, 0.4, light ? c(ink.blue, 0.62) : "rgb(38,58,112)", 0.45);
    for (const v of [x + 2.6, x + 31.4]) disc(g, v, y + 2.6, 0.9, c(ink.rose, 0.95, 0.85), 0.2);
    const line = chalk(light ? 0.95 : 0.7);
    for (let i = 0; i < 12; i++) {
      const [u, v] = [Math.cos((i / 12) * TAU), Math.sin((i / 12) * TAU)];
      const [mx, my] = [x + 17, y + 17];
      if (kind === 0) draw(g, `M${mx} ${my}Q${mx + u * 9} ${my - 8 + v * 4} ${mx + u * 12} ${my + 7 + v * 4}`, 0.6, line);
      if (kind === 1) draw(g, `M${mx + u * 3} ${my + v * 3}L${mx + u * (i % 2 ? 7 : 12)} ${my + v * (i % 2 ? 7 : 12)}`, 0.8, line);
      if (kind === 2) for (const far of [5, 11]) disc(g, mx + u * far, my + v * far, 0.9, line, 0);
    }
    draw(g, `M${x + 7} ${y + 34}l20 0M${x + 10} ${y + 36.6}l14 0`, 0.6, line);
  };
  const room = (g: Pen, from: number) => {
    const G = g.createLinearGradient(RIGHT - 30, 0, RIGHT, 0);
    const wall = pick<Rgb>([222, 214, 232], [38, 34, 82]);
    G.addColorStop(0, shine(wall, 1));
    G.addColorStop(1, shine(wall, 0));
    box(g, from, -126, RIGHT - from, 126, G);
    for (let x = -880; x < RIGHT - 30; x += 12) if (x > from) box(g, x, -126, 0.6, 122, shine([40, 26, 60], light ? 0.08 : 0.2));
    box(g, from, GROUND, RIGHT - from, 6, wood(0.86));
    draw(g, `M${from} ${GROUND}L${RIGHT - 16} ${GROUND}`, 0.6);
    for (let x = -880; x < RIGHT; x += 30) if (x > from) box(g, x, GROUND, 0.6, 6, shine([30, 20, 40], 0.3));
  };
  const pane = (g: Pen) => {
    const { x, y, w, h } = PANE;
    inside(g, `M${x} ${y}h${w}v${h}h${-w}Z`, () => {
      box(g, x, y, w, h, light ? "rgb(226,234,244)" : "rgb(16,18,46)");
      sky(g, x, x + w, ink.night, mix(ink.plum, ink.rose, 0.3), 0, 1.3);
      stars(g, x, x + w, -40, [214, 222, 255], 9);
      const q = seeded(14);
      for (const [far, base] of [[0.5, 34], [0.85, 20]] as const) for (let v = x - 4; v < x + w; ) {
        const [ww, hh] = [9 + q() * 10, base + q() * 12];
        const tint = c(mix(ink.night, ink.plum, 0.4), 0.3 + far * 0.4, 0.5 + far * 0.3);
        form(g, `M${v} 0L${v} ${-hh}L${v + ww / 2} ${-hh - 6}L${v + ww} ${-hh}L${v + ww} 0Z`, tint, 0.3);
        for (let i = 0; i < 3; i++) if (q() < 0.7) box(g, v + 1.6 + q() * (ww - 5), -hh + 3 + q() * 12, 1.7, 2.3, light ? c([168, 198, 224], 0.9) : "rgb(214,178,132)");
        v += ww + 0.6;
      }
      // The balcony from which it will go up.
      box(g, x, -9, w, 9, c(ink.stone, 0.85, 0.5));
      for (let v = x + 5; v < x + w; v += 9) draw(g, `M${v}-9L${v}-25`, 0.8, c(ink.iron, 0.9, 0.8));
      draw(g, `M${x}-25L${x + w}-25`, 1.5, c(ink.iron, 0.9, 0.8));
    });
  };
  const frame = (g: Pen) => {
    const { x, y, w, h } = PANE;
    draw(g, `M${x} ${y + h}L${x} ${y}L${x + w} ${y}L${x + w} ${y + h}`, 4.4);
    draw(g, `M${x} ${y + h}L${x} ${y}L${x + w} ${y}L${x + w} ${y + h}`, 3.2, c(ink.cream, 0.95, 0.56));
    draw(g, `M${x + w / 2 + 30} ${y}l0 ${h}M${x} ${y + 24}l${w} 0`, 1.3, c(ink.cream, 0.95, 0.5));
    // A curtain on each side of it.
    for (const [a, way] of [[x - 5, 1], [x + w + 5, -1]] as const) {
      form(g, `M${a - way * 5} -120C${a - way * 4}-80 ${a - way * 6}-50 ${a - way * 7}-3L${a + way * 5}-3C${a + way * 4}-40 ${a + way * 11}-80 ${a + way * 13}-120Z`, c(mix(ink.brick, ink.plum, pick(0, 0.4)), 0.86, 0.5), 0.5);
      for (const v of [-3, 1, 4]) draw(g, `M${a + way * v * 1.4}-120Q${a + way * v}-60 ${a + way * v * 0.8}-4`, 0.45, shine([60, 20, 30], 0.35));
    }
  };

  /** A rocket on its stick, standing on 0, 0. */
  const rocket = (g: Pen, tint: Rgb = ink.blue) => {
    draw(g, "M-2 2L-2-14", 1, wood(1.2));
    plate(g, -2.4, -19, 6, 12, 0.6, c(tint, 0.95, 0.8), 0.5);
    draw(g, "M-2-10L3.2-11.6M-2-14L3.2-15.6", 1.2, c(ink.cream, 0.98, 0.86));
    form(g, "M-3.6-19L.6-26L4.8-19Z", c(ink.rose, 0.95, 0.84), 0.5);
  };
  /** One ring of it in the sky: every star flies to its place, stays there as long as one can count them, and hangs down in glitter. `p` is its age, 0 to 1. */
  const ring = (g: Pen, layer: number, p: number, strong: number, t: number) => {
    const reach = SKY.r / LAYERS[2].r;
    const on = (sx: number, sy: number, w: number) => {
      const out = (1 - Math.max(0, 1 - w) ** 4.4) * reach;
      return [SKY.x + sx * out, SKY.y + sy * out + w ** 1.7 * 44] as const;
    };
    const tint = light ? TINTS[layer] : mix(TINTS[layer], [255, 255, 255], 0.16);
    const mine = STARS.filter((one) => one.layer === layer);
    const from = Math.max(0, p * 1.1 - 0.5);
    // The tail is brightest at the star and ends in nothing: a line as strong at both ends would be a stick.
    for (let i = 0; i < 6; i++) {
      let d = "";
      for (const { x: sx, y: sy } of mine) for (const turn of [-0.045, 0.045]) for (const j of [0, 1]) {
        const w = from + ((p - from) * (i + j)) / 6;
        d += `${j ? "L" : "M"}${on(sx - sy * turn * (1 - (i + j) / 6), sy + sx * turn * (1 - (i + j) / 6), w).map((v) => v.toFixed(1)).join(" ")}`;
      }
      draw(g, d, 0.35 + i * pick(0.05, 0.09), shine(light ? tint : mix(ink.lamp, tint, i / 5), strong * (0.06 + (i / 5) ** 1.6 * 0.74)));
    }
    for (const [i, { x: sx, y: sy }] of mine.entries()) {
      const [fx, fy] = on(sx, sy, p);
      if (!light) glow(g, fx, fy, 5.4, tint, 0.62 * strong);
      disc(g, fx, fy, light ? 0.8 : 1.15, shine(light ? tint : mix(tint, [255, 255, 255], 0.6), strong), 0);
      // What glitters falls out of the tail.
      for (let k = 0; k < 5; k++) {
        if (Math.sin(t * 17 + i * 2.7 + k * 4.1) < 0.1) continue;
        const [gx, gy] = on(sx, sy, from + (p - from) * ((k * 0.37 + i * 0.17) % 1));
        disc(g, gx + Math.sin(i * 7 + k) * 1.2, gy + 1 + ((i * 3 + k * 5) % 4), 0.45, shine(light ? tint : [255, 236, 196], 0.9 * strong), 0);
      }
    }
  };
  /** The window on the floor and across the board, with its bars, in the colour of the ring that has just opened. */
  const lightOf = (g: Pen, throws: readonly number[]) => throws.forEach((k, layer) => {
    if (k < 0.003) return;
    const tint = mix(TINTS[layer], [255, 255, 255], 0.1);
    const wash = g.createLinearGradient(PANE.x + 6, 0, -150, 0);
    for (const [share, alpha] of [[0, 0], [0.05, 0.32], [0.5, 0.15], [1, 0]] as const) wash.addColorStop(share, shine(tint, alpha * k));
    box(g, -150, -126, PANE.x + 156, 128, wash);
    const falls = g.createLinearGradient(SHEET.x + SHEET.w, 0, SHEET.x + 14, 0);
    falls.addColorStop(0, shine(tint, 0.5 * k));
    falls.addColorStop(1, shine(tint, 0));
    g.fillStyle = falls;
    // Slanting, as light comes in at a window that is higher than the ones who look out of it.
    const pane = (u1: number, u2: number, v1: number, v2: number) => {
      const on = (u: number, v: number) => `${(SHEET.x + SHEET.w - u * 92).toFixed(1)} ${(-104 + v * 70 + u * 30).toFixed(1)}`;
      g.fill(new Path2D(`M${on(u1, v1)}L${on(u2, v1)}L${on(u2, v2)}L${on(u1, v2)}Z`));
    };
    for (const [u1, u2] of [[0, 0.22], [0.26, 1]]) for (const [v1, v2] of [[0, 0.24], [0.29, 0.98]]) pane(u1, u2, v1, v2);
    for (const [a, b] of [[106, 66], [62, 6], [2, -44]]) {
      const G = g.createLinearGradient(108, 0, -50, 0);
      G.addColorStop(0, shine(tint, 0.8 * k));
      G.addColorStop(1, shine(tint, 0));
      form(g, `M${a} ${GROUND}L${b} ${GROUND}L${b - 14} 3L${a - 14} 3Z`, G, 0);
    }
    pool(g, 158, GROUND + 1, 70, tint, 0.8 * k, 5);
  });
  /** The sheet itself: line by line, star by star, until it is full. */
  const sheetOf = (g: Pen, t: number, burns: (layer: number) => number) => {
    const { x, y, w, h } = SHEET;
    // ── The sheet: when it is full it goes up, and there is a clean one behind it ──
    const rolled = smooth((t - DAY.rolls) / 4.4);
    inside(g, `M${x} ${y}h${w}v${h}h${-w}Z`, () => {
      for (let v = x; v < x + w; v += 7.45) box(g, v, y, 0.3, h, chalk(light ? 0.3 : 0.12));
      for (let v = y; v < y + h; v += 7.4) box(g, x, v, w, 0.3, chalk(light ? 0.3 : 0.12));
    });
    if (rolled < 1) inside(g, `M${x} ${y}h${w}v${h * (1 - rolled)}h${-w}Z`, () => {
      const { x: hx, y: hy, r } = HEART;
      const line = chalk(light ? 1 : 0.7);
      const round = smooth((t - DAY.round) / 5);
      const spot = (a: number, far: number) => `${(hx + Math.sin(a) * far).toFixed(1)} ${(hy - Math.cos(a) * far).toFixed(1)}`;
      for (const far of [r, r - 2.6]) {
        let d = "";
        for (let i = 0; i <= 48 * round; i++) d += `${i ? "L" : "M"}${spot((i / 48) * TAU, far)}`;
        if (round > 0.02) draw(g, d, far === r ? 1.2 : 0.6, line);
      }
      if (round > 0 && round < 1) {
        // The compasses: one leg in the middle, the other one writes.
        const a = round * TAU;
        const [kx, ky] = [hx + Math.sin(a - 0.5) * 30 - 4, hy - Math.cos(a - 0.5) * 30 - 12];
        draw(g, `M${hx} ${hy}L${kx} ${ky}L${spot(a, r)}`, 1.8, c(ink.gold, 0.98, 0.95));
        disc(g, kx, ky, 2.4, c(ink.gold, 0.98, 0.95), 0.4);
      }
      // The cup that lifts it, with its fuse, and the powder in the middle.
      const cup = smooth((t - DAY.cup) / 1.6);
      if (cup > 0) {
        g.globalAlpha = cup;
        draw(g, `M${hx - 12} ${hy + r - 1.6}L${hx - 9} ${hy + r + 7}L${hx + 9} ${hy + r + 7}L${hx + 12} ${hy + r - 1.6}M${hx} ${hy + r + 7}q3 4 9 3.4`, 1, line);
        for (let i = 0; i < 9; i++) disc(g, hx - 7 + (i % 5) * 3.4 + (i > 4 ? 1.7 : 0), hy + r + 2 + (i > 4 ? 3 : 0), 0.7, line, 0);
        for (let i = 0; i < 14; i++) disc(g, hx + Math.cos(i * 2.4) * Math.sqrt(i) * 1.3, hy + Math.sin(i * 2.4) * Math.sqrt(i) * 1.3, 0.6, line, 0);
        g.globalAlpha = 1;
      }
      const laid = Math.min(COUNT, (t - DAY.stars) / DAY.each);
      // Which is which, written beside it. Every line ends under a star of its own ring, and passes below all the others.
      let first = 0;
      LAYERS.forEach(({ n, name }, layer) => {
        const { x: sx, y: sy } = STARS[first + SHOWN[layer]];
        const k = smooth((laid - first - n + 2) / 2);
        first += n;
        if (k <= 0) return;
        g.globalAlpha = k;
        const ly = hy - 24 + layer * 19;
        draw(g, `M${hx + sx} ${hy + sy}L${hx + r + 6} ${ly}L${hx + r + 11} ${ly}`, 0.8, line);
        disc(g, hx + r + 14.4, ly, 3.4, c(TINTS[layer], 0.98, 0.94), 0.4);
        words(g, name, hx + r + 19.4 + name.length * 1.9, ly + 0.5, 5.8, line, 700);
        g.globalAlpha = 1;
      });
      STARS.forEach(({ layer, x: sx, y: sy }, i) => {
        const k = Math.min(1, Math.max(0, (laid - i) * 1.6));
        if (k <= 0) return;
        const lit = burns(layer);
        if (lit > 0.02) glow(g, hx + sx, hy + sy, 7, TINTS[layer], 0.8 * lit);
        star(g, hx + sx, hy + sy, (2.5 + (1 - k) * 1.6) * (1 + lit * 0.14), TINTS[layer], pick(1, 0.72 + 0.34 * lit));
      });
    });
    if (rolled > 0 && rolled < 1) {
      const at2 = y + h * (1 - rolled);
      plate(g, x - 2, at2 - 3 - rolled * 2, w + 4, 6 + rolled * 4, 3, c(mix(ink.blue, ink.cream, 0.4), 0.95, 0.8), 0.5);
    }
  };

  return {
    beside: {
      view: (g, from) => {
        room(g, from);
        pane(g);
        frame(g);
        const { x, y, w, h } = SHEET;
        // The board on its two legs.
        draw(g, `M${x + 12} -14L${x + 4} ${GROUND + 1}M${x + w - 12} -14L${x + w - 4} ${GROUND + 1}`, 3, wood(0.8));
        plate(g, x - 5, y - 4, w + 10, h + 8, 1.4, wood(1), 0.6);
        box(g, x, y, w, h, light ? "rgb(104,146,198)" : "rgb(34,52,112)");
        plate(g, x - 4, y + h + 3, w + 8, 3, 0.6, wood(0.86), 0.45);
        for (const [v, tint] of [[4, ink.rose], [10, ink.cream], [17, ink.gold]] as const) draw(g, `M${x + v} ${y + h + 2.6}l5-.4`, 1.6, c(tint, 1, 0.9));
        // More of them on the wall, stars by the jar, and rolls for the ones nobody has thought of yet.
        for (const [i, v] of [-98, -142, -186].entries()) sketch(g, v, -100 + (i % 2) * 8, i);
        plate(g, -106, -22, 50, 2.4, 0.5, wood(1), 0.4);
        draw(g, "M-102-20l0 17M-60-20l0 17", 1.6, wood(1));
        for (let j = 0; j < 3; j++) {
          plate(g, -103 + j * 11.6, -36, 9.4, 14, 1.6, shine([210, 230, 250], light ? 0.5 : 0.2), 0.5);
          for (let k = 0; k < 9; k++) disc(g, -101 + j * 11.6 + (k % 3) * 2.7, -24 - Math.floor(k / 3) * 2.8, 1.3, c(TINTS[j], 0.98, 0.76), 0.25);
          plate(g, -103.4 + j * 11.6, -38, 10.2, 2.6, 0.5, c(ink.brick, 0.9, 0.6), 0.35);
        }
        // The small lamp one draws by.
        if (!light) {
          glow(g, -62, -31, 30, ink.lamp, 0.5);
          pool(g, -62, GROUND + 1, 44, ink.lamp, 0.24, 4);
        }
        draw(g, "M-62-22l0-6M-65-22.4l6 0", 1.2, c(ink.iron, 0.95, 0.8));
        form(g, "M-67.4-28L-64.6-35L-59.4-35L-56.6-28Z", light ? c(ink.mint, 0.9) : "rgb(255,222,156)", 0.5);
        for (let j = 0; j < 5; j++) plate(g, -164 + j * 7, -36 - (j % 2) * 5, 5, 34 + (j % 2) * 5, 0.8, c([ink.cream, ink.blue, ink.cream, ink.slate, ink.cream][j], 0.95, 0.5), 0.4);
        plate(g, -168, -20, 42, 17, 0.8, wood(0.96), 0.5);
        // Further back they are kept: shells in paper, small ones and large ones, and one drawing that took all winter.
        if (from < -230) {
          plate(g, -420, -106, 96, 62, 0.4, light ? c(ink.blue, 0.5) : "rgb(32,46,98)", 0.45);
          const line = chalk(light ? 0.9 : 0.42);
          draw(g, "M-404-76L-352-76Q-338-76-332-70Q-338-64-352-64L-404-64ZM-404-76L-412-82L-404-64M-404-64L-412-58L-404-70M-388-76l0 12M-370-76l0 12M-404-52l72 0M-404-54l0 4M-332-54l0 4", 0.8, line);
          for (const [x0, n, r2] of [[-300, 5, 6], [-470, 4, 9], [-700, 3, 13]] as const) {
            plate(g, x0 - r2 - 4, -16, n * r2 * 2.3 + 8, 2.4, 0.5, wood(0.8), 0.4);
            draw(g, `M${x0 - r2} -14l0 11M${x0 + n * r2 * 2.3 - r2 - 2} -14l0 11`, 1.6, wood(0.8));
            for (let j = 0; j < n; j++) {
              disc(g, x0 + j * r2 * 2.3, -16 - r2, r2, c([ink.cream, ink.wood, ink.slate][j % 3], 0.8, 0.4), 0.45);
              draw(g, `M${x0 + j * r2 * 2.3 - r2} ${-16 - r2}l${r2 * 2} 0M${x0 + j * r2 * 2.3} ${-16 - r2 * 2}l0-3`, 0.7, c(ink.iron, 0.6, 0.4));
            }
          }
          plate(g, -590, -76, 30, 72, 0.6, c(ink.slate, 0.8, 0.44), 0.5);
          disc(g, -565, -38, 1.1, c(ink.gold, 0.9, 0.6), 0);
        }
        if (!light) pool(g, 20, GROUND + 1, 80, ink.blue, 0.16, 5);
      },
      moves: (g, sinceOpened) => {
        const t = (sinceOpened + STARTS) % 60;
        const beat = (rounds: number, late = 0) => Math.sin((t / 60) * TAU * rounds + late);
        const { y } = SHEET;
        const lives = (layer: number) => (t - DAY.opens - layer * DAY.late) / 7;
        const burns = (layer: number) => (lives(layer) > 0 && lives(layer) < 1 ? smooth(lives(layer) * 30) * (1 - smooth((lives(layer) - 0.5) / 0.5)) : 0);
        /** What each ring throws into the room: a moment, and then the next colour is there. */
        const throws = LAYERS.map((_, layer) => (lives(layer) > 0 ? smooth(lives(layer) * 40) * (1 - smooth((lives(layer) - (layer === 2 ? 0.2 : 0.1)) / 0.34)) : 0));

        // What falls in lies on the sheet, and not on what is written there.
        if (!light) lightOf(g, throws);
        sheetOf(g, t, burns);

        // ── Outside ──
        inside(g, `M${PANE.x + 2} ${PANE.y + 2}h${PANE.w - 4}v${PANE.h - 3}h${4 - PANE.w}Z`, () => {
          const flight = (t - DAY.up) / (DAY.opens - DAY.up);
          if (t < DAY.up || t > DAY.stands) at(g, ROCKET.x, ROCKET.y, 1, () => rocket(g));
          else if (flight < 1) {
            const v = 1 - (1 - flight) ** 1.7;
            const on = (u: number) => [ROCKET.x + (SKY.x - ROCKET.x) * u, ROCKET.y - 14 + (SKY.y - ROCKET.y + 14) * u] as const;
            const [fx, fy] = on(v);
            if (!light) glow(g, fx, fy, 22, ink.lamp, 0.8);
            for (let i = 0; i < 16; i++) {
              const [bx, by] = on(Math.max(0, v - i * 0.026));
              disc(g, bx + Math.sin(i * 5 + t * 20) * i * 0.1, by, 1.5 - i * 0.085, shine(pick([224, 140, 40], [255, 232, 176]), (1 - i / 16) ** 1.4), 0);
            }
          }
          if (!light) LAYERS.forEach((_, layer) => glow(g, SKY.x, SKY.y + 6, SKY.r * 1.5, TINTS[layer], 0.42 * throws[layer]));
          // The outermost ring is the farthest back, so that the small gold one is never covered.
          // All of them fly together, so their order is never another one than on the sheet: only the light comes to one ring after the other.
          const age = lives(0);
          for (const layer of [2, 1, 0]) {
            const waits = age > 0 && lives(layer) <= 0.04 ? 0.22 * smooth(age * 14) : 0;
            const strong = Math.max(burns(layer), waits);
            if (strong > 0) ring(g, layer, age, strong, t);
          }
        });
        frame(g);

        // ── The line for the spark is short, and lies out there where nothing can burn ──
        const burnt = Math.min(1, Math.max(0, (t - DAY.spark) / (DAY.up - DAY.spark)));
        const fuse = (u: number) => [126 + (ROCKET.x - 128) * u + Math.sin(u * 15) * 1.7, GROUND - 0.6 - u * 6 + Math.cos(u * 15) * 1.1] as const;
        const outside = t > DAY.stands || t < DAY.home ? 1 - (t < DAY.home ? smooth(t / DAY.home) : 0) : smooth((t - DAY.out) / 2.6) * (1 - smooth((t - DAY.back) / 2.6));
        const goes = t > DAY.takes ? smooth((t - DAY.takes - 0.2) / (DAY.stands - DAY.takes - 0.2)) : outside;
        const mx = 94 - 13 * smooth((t - DAY.fetches) / 0.9) * (1 - goes) + 26 * goes;
        if (t > DAY.stands || t < DAY.up) {
          let d = "";
          for (let i = 0; i <= 20; i++) d += `${i ? "L" : "M"}${fuse((t < DAY.up ? burnt : 0) + ((1 - (t < DAY.up ? burnt : 0)) * i) / 20).map((v) => v.toFixed(1)).join(" ")}`;
          draw(g, d, 0.9, c(ink.cream, 0.98, 0.8));
        }
        if (burnt > 0 && burnt < 1) {
          const [fx, fy] = fuse(burnt);
          if (!light) glow(g, fx, fy, 18, ink.lamp, 0.9);
          for (let i = 0; i < 7; i++) {
            const a = i * 2.4 + Math.floor(t * 12);
            draw(g, `M${fx} ${fy}l${Math.cos(a) * 4} ${-Math.abs(Math.sin(a)) * 5}`, 0.7, light ? "rgb(214,130,30)" : "rgb(255,232,176)");
          }
        }

        // ── The two of them, and the ones that are still to come ──
        for (const [v, turn, tint] of [[66.4, -0.05, 1], [70, 0.004, 0], [73.4, 0.04, 2]] as const) at(g, v, GROUND - 8, 0.86, () => rocket(g, TINTS[tint]), turn);
        form(g, `M62.6 ${GROUND - 11}L77 ${GROUND - 11}L75.4 ${GROUND + 1}L64.2 ${GROUND + 1}Z`, c(ink.iron, 0.86, 0.6), 0.5);
        draw(g, `M63.2 ${GROUND - 8}l13.2 0`, 0.6);
        const lights = (px: number, py: number, s: number, clothes: Clothes, pose: Pose) => {
          // Whoever stands at the window has its colour along the side that looks out.
          if (!light) LAYERS.forEach((_, layer) => {
            if (throws[layer] < 0.03) return;
            const { all, somebody: glowing } = LIT[layer];
            g.globalAlpha = throws[layer];
            glowing(g, px + 1, py - 0.2, s, { ...clothes, coat: all, legs: all, hair: all, skin: all, hatInk: all, apron: undefined }, pose);
            g.globalAlpha = 1;
          });
          somebody(g, px, py, s, clothes, pose);
        };
        const count = (t - DAY.stars) / DAY.each;
        const lays = count > -1.5 && count < COUNT;
        const next = STARS[Math.min(COUNT - 1, Math.max(0, Math.ceil(count)))];
        const before = STARS[Math.min(COUNT - 1, Math.max(0, Math.ceil(count) - 1))];
        const between = smooth(count - Math.floor(count));
        const cheers = smooth((t - DAY.opens - 0.3) / 0.5) * (1 - smooth((t - DAY.falls) / 1));
        const looksOut = t > DAY.match && t < DAY.rolls - 1;
        const cx = 40 + (t > DAY.match - 2.6 ? 42 * smooth((t - DAY.match + 2.6) / 2.4) - 42 * smooth((t - DAY.rolls + 1) / 4) : 0);
        const walks = (t > DAY.match - 2.6 && t < DAY.match - 0.2) || (t > DAY.rolls - 1 && t < DAY.rolls + 3);
        const [reach, hop] = [lays ? 1.55 : 0.3 + 0.9 * smooth((t - DAY.spark) / 0.6) * (1 - smooth((t - DAY.rolls + 2) / 1)) + cheers * 0.7, cheers * Math.abs(beat(44)) * 2.6];
        lights(cx, GROUND + 1 - hop, looksOut || (t > DAY.match - 2.6 && t < DAY.match) ? 21 : -21, child, { near: reach + cheers * 0.1 * beat(88), far: 0.3 + cheers * 1.5, step: walks ? beat(70) * 0.8 : 0.1, up: hop > 0.2 });
        if (lays) {
          // A long stick with a colour at its end.
          const k = smooth((count + 1.5) / 1.5);
          const [hx, hy] = [cx + handOf(-21, 1.55)[0], GROUND + 1 + handOf(-21, 1.55)[1]];
          const target = [HEART.x + before.x + (next.x - before.x) * between, HEART.y + before.y + (next.y - before.y) * between] as const;
          const [tx, ty] = [hx - 6 + (target[0] - hx + 6) * k, hy - 16 + (target[1] - hy + 16) * k];
          draw(g, `M${hx + (hx - tx) * 0.12} ${hy + (hy - ty) * 0.12}L${tx} ${ty}`, 1.1, c(ink.cream, 0.98, 0.8));
          disc(g, tx, ty, 1.7, c(TINTS[next.layer], 0.98, 0.95), 0.4);
        }
        const strikes = smooth((t - DAY.match) / 0.5) * (1 - smooth((t - DAY.spark - 0.3) / 0.4));
        const pulls = smooth((t - DAY.rolls + 0.5) / 0.6) * (1 - smooth((t - DAY.rolls - 4.4) / 0.6));
        const carries = t > DAY.takes && t < DAY.stands;
        const outwards = (t > DAY.out && t < DAY.back) || (t > DAY.back + 2.4 && t < DAY.rolls - 1) || t > DAY.takes;
        const near = carries ? 0.8 : 0.5 + pulls * (1.2 + 0.24 * beat(60)) + strikes * 0.05 + cheers * 1;
        lights(mx, GROUND + 1, outwards ? 27 : -27, master, { near, far: 0.3 + pulls * (1.2 - 0.3 * beat(60)) + cheers * 0.5, lean: strikes * 0.09, step: (goes > 0.02 && goes < 0.98) || (t > DAY.fetches && t < DAY.takes) ? beat(56) * 0.7 : 0.15 });
        const [mhx, mhy] = [mx + handOf(outwards ? 27 : -27, near, { lean: strikes * 0.09 })[0], GROUND + 1 + handOf(27, near, { lean: strikes * 0.09 })[1]];
        if (carries) at(g, mhx + 2, mhy + 4, 1, () => rocket(g));
        if (strikes > 0.3) {
          if (!light) glow(g, mhx + 2.4, mhy + 2, 11, ink.lamp, 0.8);
          draw(g, `M${mhx} ${mhy}l2 2`, 0.7, wood(1.2));
          disc(g, mhx + 2.6, mhy + 2.4, 1, light ? "rgb(236,140,40)" : "rgb(255,236,180)", 0);
        }
        // The cord by which a finished sheet goes up.
        const [ex, ey] = pulls > 0.5 ? [mhx, mhy] : [89.6 + 0.3 * beat(9), -30];
        draw(g, `M89.6 ${y}Q${(89.6 + ex) / 2} ${(y + ey) / 2} ${ex} ${ey}`, 0.6, c(ink.cream, 0.9, 0.6));
        disc(g, ex, ey + 1.2, 1.3, c(ink.gold, 0.95, 0.8), 0.3);
      },
    },
  };
};
