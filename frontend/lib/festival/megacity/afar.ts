import { TAU, glow, seeded, smooth, type Pen, type Rgb } from "../look";
import type { Mega } from "./inks";

/** One depth of towers behind a place: how much of them comes through the air, between which heights they end, how wide they are and where they stand. */
type Plane = { seed: number; k: number; low: number; high: number; wide: readonly [least: number, more: number]; foot?: number };
/** A tower so high that the picture ends before it does: its left side, its width and how near it is. */
type Giant = readonly [x: number, w: number, k: number];
/** A side of a tower that is close: from floor to roof it is more than fits. */
type Front = { x: number; w: number; top: number; foot: number; seed: number; tint?: Rgb; share?: number };

/** The farthest a place goes to the left. Towers are counted from there, so they stand where they stand however much of a place is seen. */
const FARTHEST = -900;
const OVER = 126;
const STOREY = 5;

/** The city as it is seen from every one of its places: air by day and by night, towers in it that end above the picture, and what is known from far away. */
export function megaAfar({ look, light, tone, ink, pick, c, box, shine, pens }: Mega) {
  const { isLit } = look;
  const { form, draw, disc } = pens;
  const air: Rgb = pick([108, 146, 190], ink.smog);
  /** What is between the towers: blue by day, and after dark the light of the streets, in the colour this part of the city has. */
  const sky = (g: Pen, from: number, to: number, tint: Rgb = ink.glare, foot = 0) => {
    const G = g.createLinearGradient(0, -OVER, 0, foot);
    for (const [at, alpha] of pick([[0, 0.42], [0.55, 0.2], [1, 0]], [[0, 0], [0.35, 0.05], [1, 0.26]])) G.addColorStop(at, shine(pick([138, 184, 222], tint), alpha));
    g.fillStyle = G;
    g.fillRect(from, -OVER, to - from, OVER + foot);
  };
  /** The body of a tower far away: the air at its foot is thicker than at its head. */
  const body = (g: Pen, foot: number, top: number, k: number, tint: Rgb) => {
    const G = g.createLinearGradient(0, top, 0, foot);
    const strong = pick(k, k * 0.8);
    G.addColorStop(0, tone(strong, tint));
    G.addColorStop(1, tone(strong * pick(0.42, 0.62), tint));
    return G;
  };
  const windows = (g: Pen, x: number, w: number, top: number, foot: number, k: number, seed: number) => {
    const q = seeded(seed);
    const [across, down] = [2.6, 3.6];
    for (let y = top + 3; y < foot - 2; y += down) {
      // Floors are awake or asleep together, so light comes in patches.
      const zone = Math.sin(Math.floor((y - top) / 18) * 2.7 + seed);
      for (let u = 1.6; u < w - 1.8; u += across) {
        const v = q();
        if (light) {
          if (v < 0.3) box(g, x + u, y, 1.4, 1.5, `rgba(255,255,255,${0.5 * k + 0.12})`);
        } else if (v < 0.13 + zone * 0.11 && isLit(Math.round(x + u + y))) box(g, x + u, y, 1.1, 1.3, shine(q() < 0.8 ? ink.lamp : ink.cyan, (0.3 + q() * 0.6) * Math.min(1, k * 2.2)));
      }
    }
  };
  /** One tower, with one of the heads towers have. */
  const tower = (g: Pen, x: number, w: number, top: number, foot: number, k: number, seed: number, tint: Rgb = air) => {
    const q = seeded(seed);
    g.fillStyle = body(g, foot, top, k, tint);
    const kind = Math.floor(q() * 5);
    const step = Math.min(14, (foot - top) * 0.2);
    if (kind === 0 && w > 9) {
      g.fillRect(x, top + step, w, foot - top - step);
      g.fillRect(x + w * 0.22, top, w * 0.56, step + 0.5);
    } else if (kind === 1) {
      g.beginPath();
      for (const [px, py] of [[x, foot], [x, top + step * 0.8], [x + w, top], [x + w, foot]]) g.lineTo(px, py);
      g.fill();
    } else g.fillRect(x, top, w, foot - top);
    if (kind === 2) g.fillRect(x + w * 0.46, top - step * 1.1, 0.9, step * 1.1);
    // Its side away from the light.
    box(g, x + w * 0.74, top + (kind < 2 ? step : 0), w * 0.26, foot - top - (kind < 2 ? step : 0), shine([10, 18, 40], pick(0.07, 0.16)));
    if (kind === 2 && !light) disc(g, x + w * 0.46 + 0.4, top - step * 1.1, 0.8, shine(ink.red, 0.9), 0);
    windows(g, x, w, top + (kind < 2 ? step : 0), foot, k, seed);
  };
  const plane = (g: Pen, from: number, to: number, { seed, k, low, high, wide, foot = 0 }: Plane, tint?: Rgb) => {
    const q = seeded(seed);
    for (let x = FARTHEST; x < to; ) {
      const [w, up, gap, own] = [wide[0] + q() * wide[1], q(), q(), Math.round(q() * 9e3)];
      // They come in crowds, with lower roofs between them.
      const crowd = 0.5 + 0.5 * Math.sin(x * 0.021 + seed) * Math.sin(x * 0.0083 + seed * 2);
      if (x + w > from) tower(g, x, w, foot - low - (high - low) * crowd * (0.35 + 0.65 * up), foot, k, own, tint);
      x += w + (gap < 0.28 ? 2 + gap * 34 : 0.4);
    }
  };
  /** Those that are higher than anything a picture holds. */
  const giants = (g: Pen, from: number, all: readonly Giant[], foot = 0, tint?: Rgb) => {
    for (const [x, w, k] of all) if (x + w > from) tower(g, x, w, -OVER - 20, foot, k, Math.round(Math.abs(x) * 7 + w), tint);
  };
  /** Thick air over what is below: nothing at `y1`, and all of it at `y2`. */
  const haze = (g: Pen, from: number, to: number, y1: number, y2: number, k = 1, tint: Rgb = pick([206, 220, 236], ink.smog)) => {
    const G = g.createLinearGradient(0, y1, 0, y2);
    G.addColorStop(0, shine(tint, 0));
    G.addColorStop(1, shine(tint, pick(0.95, 0.42) * k));
    g.fillStyle = G;
    g.fillRect(from, y1, to - from, y2 - y1);
  };
  /** The front of a tower that is close by: bays of windows that are smaller than a thumb, blinds in some of them, and a lift behind glass. */
  const front = (g: Pen, { x, w, top, foot, seed, tint = ink.steel, share = 0.34 }: Front) => {
    const q = seeded(seed);
    const G = g.createLinearGradient(x, 0, x + w, 0);
    G.addColorStop(0, c(tint, 0.8, 0.26));
    G.addColorStop(1, c(tint, 0.64, 0.34));
    g.fillStyle = G;
    g.fillRect(x, top, w, foot - top);
    const bay = 8 * 2.9 + 2.6;
    const shaft = x + bay * (1 + Math.floor((w / bay - 2) * 0.7)) + 1.4;
    for (let y = Math.ceil(top / STOREY) * STOREY, row = 0; y < foot - 1; y += STOREY, row++) {
      const zone = 0.5 + 0.5 * Math.sin(Math.floor(y / 25) * 2.3 + seed);
      if (Math.round(y / STOREY) % 9 === 0) {
        // Every ninth storey is full of machines: slats, and nobody behind them.
        for (const v of [0.6, 1.9, 3.2]) box(g, x, y + v, w, 0.8, c(ink.line, 0.5, 0.12));
        continue;
      }
      const isAwake = q() < 0.07;
      for (let b = x; b < x + w - 3; b += bay) for (let i = 0; i < 8; i++) {
        const u = b + 2.2 + i * 2.9;
        const [chance, tone] = [q(), q()];
        if (u > x + w - 2.4 || (b + 2 > shaft - 2 && b < shaft && i < 2)) continue;
        const isOn = (isAwake || chance < share * (0.3 + zone)) && isLit(Math.round(u * 3 + y));
        const glass = pick(tone < 0.5 ? shine([222, 238, 255], 0.5) : tone < 0.86 ? shine([150, 186, 220], 0.6) : shine(tone < 0.93 ? ink.cloth : ink.lamp, 0.8), shine(tone < 0.8 ? [6, 10, 20] : [70, 92, 126], 0.45));
        box(g, u, y + 1.4, 1.8, 2.4, isOn ? shine(light ? [255, 222, 150] : tone < 0.76 ? ink.lamp : ink.cyan, light ? 0.95 : 0.5 + tone * 0.45) : glass);
      }
    }
    for (let b = x; b < x + w; b += bay) (box(g, b, top, 1, foot - top, shine([255, 255, 255], pick(0.32, 0.07))), box(g, b + 1, top, 0.7, foot - top, shine([10, 18, 40], pick(0.16, 0.3))));
    box(g, shaft, top, 4.4, foot - top, light ? shine([226, 240, 255], 0.75) : shine([150, 214, 240], 0.2));
    for (let y = Math.ceil(top / STOREY) * STOREY; y < foot; y += STOREY) box(g, shaft, y, 4.4, 0.5, c(ink.line, 0.5, 0.3));
    for (const v of [0.24, 0.71]) box(g, shaft + 0.8, top + (foot - top) * v, 2.8, 4, light ? "rgb(255,214,130)" : shine(ink.lamp, 0.95));
  };
  /** The side of a tower that looks at the street: its floors run to the height of the eye. */
  const flank = (g: Pen, x1: number, x2: number, top: number, foot: number, eye: number, tint: Rgb, bright: number) => {
    box(g, Math.min(x1, x2), top, Math.abs(x2 - x1), foot - top, c(tint, pick(0.72 * bright, 0.72 * bright), 0.3 * bright));
    g.fillStyle = shine(light ? [240, 246, 255] : ink.lamp, light ? 0.3 : 0.26);
    for (let y = Math.ceil(top / STOREY) * STOREY; y < foot; y += STOREY) {
      const away = (at: number) => at + (eye - at) * 0.16;
      g.beginPath();
      for (const [px, py] of [[x1, y + 1.4], [x2, away(y + 1.4)], [x2, away(y + 3)], [x1, y + 3.4]]) g.lineTo(px, py);
      g.fill();
    }
  };

  // ── What is known from every part of the city ──
  /** The ears of the giant cat over the roofs, `s` high. */
  const ears = (g: Pen, x: number, y: number, s: number) => {
    if (!light) glow(g, x, y - s * 0.3, s * 1.5, ink.cyan, 0.3);
    const d = `M${x - s * 0.62} ${y}L${x - s * 0.62} ${y - s * 0.5}L${x - s * 0.58} ${y - s}L${x - s * 0.2} ${y - s * 0.66}L${x + s * 0.2} ${y - s * 0.66}L${x + s * 0.58} ${y - s}L${x + s * 0.62} ${y - s * 0.5}L${x + s * 0.62} ${y}Z`;
    const G = g.createLinearGradient(0, y - s, 0, y);
    G.addColorStop(0, shine(ink.cyan, pick(0.6, 0.8)));
    G.addColorStop(1, shine(ink.cyan, 0.06));
    form(g, d, G, 0);
    for (const side of [-1, 1]) box(g, x + side * s * 0.26 - s * 0.09, y - s * 0.42, s * 0.18, s * 0.16, light ? "#fff" : "rgb(226,252,255)");
  };
  /** The line that goes up to orbit, as thin as it is from far away, with somebody on their way. */
  const thread = (g: Pen, x: number, foot: number, k = 1, up = 0.6) => {
    const G = g.createLinearGradient(0, -OVER, 0, foot);
    for (const [at, alpha] of [[0, 0.15], [0.4, 0.75], [1, 0.9]]) G.addColorStop(at, shine(pick(ink.steel, [255, 226, 196]), alpha * k));
    draw(g, `M${x} ${foot}L${x} ${-OVER}`, 0.6, G);
    const y = foot + (-OVER - foot) * up;
    if (!light) glow(g, x, y, 5, ink.sign, 0.7 * k);
    box(g, x - 0.7, y - 1.4, 1.4, 2.8, shine(pick(ink.red, ink.sign), k));
  };
  /** The ring of the power station, burning. */
  const ring = (g: Pen, x: number, y: number, r: number, k = 1) => {
    if (!light) glow(g, x, y, r * 2.6, ink.glare, 0.5 * k);
    const G = g.createLinearGradient(0, y, 0, y + r * 6);
    G.addColorStop(0, shine(pick(ink.steel, [96, 112, 142]), k));
    G.addColorStop(1, shine(pick(ink.steel, [96, 112, 142]), 0));
    form(g, `M${x - r * 0.7} ${y + r}L${x + r * 0.7} ${y + r}L${x + r * 1.5} ${y + r * 6}L${x - r * 1.5} ${y + r * 6}Z`, G, 0);
    disc(g, x, y, r, shine(pick([255, 176, 92], [255, 196, 128]), 0.9 * k), 0);
    g.beginPath();
    g.arc(x, y, r * 1.36, 0, TAU);
    g.strokeStyle = shine(pick(ink.steel, [120, 140, 170]), k);
    g.lineWidth = r * 0.5;
    g.stroke();
  };
  /** One paper lantern that somebody let go in the old town. It comes past every place of the city, once. */
  const lantern = (g: Pen, x: number, y: number, s = 1) => {
    if (!light) glow(g, x, y, 11 * s, [255, 110, 70], 0.6);
    const paper = g.createLinearGradient(0, y - 2.4 * s, 0, y + 2 * s);
    paper.addColorStop(0, pick("rgb(196,46,40)", "rgb(222,62,48)"));
    paper.addColorStop(1, pick("rgb(236,96,62)", "rgb(255,190,110)"));
    g.fillStyle = paper;
    g.beginPath();
    g.ellipse(x, y, 2 * s, 2.4 * s, 0, 0, TAU);
    g.fill();
    box(g, x - 0.9 * s, y - 2.8 * s, 1.8 * s, 0.6 * s, c(ink.line, 0.9, 0.2));
    box(g, x - 0.7 * s, y + 2.1 * s, 1.4 * s, 0.6 * s, c(ink.line, 0.9, 0.2));
    draw(g, `M${x} ${y + 2.6 * s}l0 ${2 * s}`, 0.4 * s, `rgb(${ink.red})`);
  };
  /** Where it is on its way from the left to the right: it rises, and the wind takes it a little up and down. */
  const adrift = (turn: number, start: number, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number]) => {
    const u = (turn + start) % 1;
    return { x: x1 + (x2 - x1) * u, y: y1 + (y2 - y1) * u + Math.sin(u * TAU * 3) * 2.4, seen: smooth(u * 10) * smooth((1 - u) * 10) };
  };
  return { air, sky, tower, plane, giants, haze, front, flank, ears, thread, ring, lantern, adrift };
}
export type Afar = ReturnType<typeof megaAfar>;
