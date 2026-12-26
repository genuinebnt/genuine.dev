import type { Clothes } from "../../folk";
import { TAU, glow, seeded, smooth, type Look, type Pen, type Rgb } from "../../look";
import { mix, paints } from "../../paint";
import { props } from "../../props";
import { fireworks } from "../fireworks";

/** How a rocket opens. Every page has a kind of its own, so that no two skies are the same. */
type Bloom = "burst" | "ring" | "palm";

/** What the pictures of New Year are painted with: a blue night with gold in it, and paper in every colour. By day it is the first morning of the year. */
export function midnight(look: Look) {
  const { light } = look;
  const pick = <T>(day: T, night: T): T => (light ? day : night);
  const ink = {
    line: pick([54, 58, 82], [172, 184, 214]),
    night: pick([150, 180, 220], [44, 56, 112]),
    plum: pick([134, 104, 160], [122, 92, 156]),
    rose: pick([206, 84, 100], [220, 106, 118]),
    gold: pick([214, 160, 58], [234, 188, 96]),
    mint: pick([92, 160, 142], [116, 182, 162]),
    blue: pick([78, 126, 186], [110, 150, 212]),
    cream: pick([248, 240, 222], [232, 222, 200]),
    stone: pick([196, 192, 200], [118, 122, 154]),
    slate: pick([126, 136, 164], [70, 78, 116]),
    brick: pick([196, 124, 104], [150, 92, 92]),
    wood: pick([160, 112, 74], [150, 108, 82]),
    iron: pick([72, 78, 102], [92, 102, 140]),
    black: pick([52, 50, 70], [48, 50, 78]),
    skin: pick([226, 174, 142], [192, 144, 118]),
    lamp: [255, 212, 134],
  } satisfies Record<string, Rgb>;
  // By night an outline is only the dark between two things.
  const paint = paints(look, pick(ink.line, [34, 38, 70]));
  const { pens, c, shine, box } = paint;
  const { form, draw, disc, plate, at } = pens;
  const things = props(paint, ink);
  const { burst } = fireworks(look);
  /** A lit window has a halo hardly wider than itself: in a town there are many, and none of them is the brightest thing. */
  const window: typeof things.window = (g, x, y, w, h, on = 1, tint = ink.lamp) => {
    if (!light && on > 0.3) glow(g, x + w / 2, y + h / 2, Math.max(w, h) * 0.7, tint, 0.34 * on);
    box(g, x, y, w, h, light ? shine(mix([168, 198, 224], tint, on * 0.62), 1) : `rgb(${mix([30, 38, 60], tint, on * 0.94).map(Math.round)})`);
  };

  const PAPER: readonly Rgb[] = [ink.gold, ink.rose, ink.blue, ink.mint, ink.cream, ink.plum];
  const HAIR: readonly Rgb[] = [[66, 46, 40], [120, 74, 44], [206, 160, 92], [40, 34, 40], [176, 178, 188], [150, 70, 44]];
  /** Everybody has put on the best they have, and half of them a paper hat. */
  const guests: readonly Clothes[] = [
    { coat: ink.rose, legs: ink.black, hair: HAIR[0], skirt: true, hat: "bun" },
    { coat: ink.black, legs: ink.black, hair: HAIR[3], hat: "party", hatInk: ink.gold, scarf: ink.cream },
    { coat: ink.gold, legs: ink.plum, hair: HAIR[1], skirt: true },
    { coat: ink.blue, legs: ink.black, hair: HAIR[2], hat: "party", hatInk: ink.rose },
    { coat: ink.plum, legs: ink.black, hair: HAIR[4], hat: "top", hatInk: ink.black, scarf: ink.gold },
    { coat: ink.mint, legs: ink.iron, hair: HAIR[5], skirt: true, hat: "party", hatInk: ink.blue },
    { coat: ink.cream, legs: ink.iron, hair: HAIR[0], scarf: ink.rose },
    { coat: ink.slate, legs: ink.black, hair: HAIR[1], hat: "bobble", hatInk: ink.mint, scarf: ink.gold },
  ];

  /** Small flags on a line between two places, hanging `slack` deep. They stir a little when `t` is given. */
  const flags = (g: Pen, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number], slack: number, t = 0, every = 8) => {
    const on = (u: number) => [x1 + (x2 - x1) * u, y1 + (y2 - y1) * u + slack * 4 * u * (1 - u)] as const;
    draw(g, `M${x1} ${y1}Q${(x1 + x2) / 2} ${(y1 + y2) / 2 + slack * 2} ${x2} ${y2}`, 0.5, c(ink.line, 0.7, 0.4));
    const n = Math.max(2, Math.round(Math.hypot(x2 - x1, y2 - y1) / every));
    for (let i = 0; i < n; i++) {
      const [x, y] = on((i + 0.5) / n);
      at(g, x, y, 1, () => form(g, "M-2.6 0L2.6 0L0 5.6Z", c(PAPER[(i * 5) % 6], 0.94, 0.8), 0.3), Math.sin((t / 60) * TAU * 12 + i * 1.7) * 0.16);
    }
  };
  /** A balloon on its string, held at x, y. */
  const balloon = (g: Pen, x: number, y: number, tint: Rgb, { long = 18, r = 5, turn = 0 } = {}) => at(g, x, y, 1, () => {
    draw(g, `M0 0Q${r * 0.4} ${-long * 0.5} 0 ${-long}`, 0.45, c(ink.line, 0.7, 0.5));
    const cy = -long - r * 1.16;
    const G = g.createRadialGradient(-r * 0.4, cy - r * 0.5, r * 0.1, 0, cy, r * 1.3);
    G.addColorStop(0, c(mix(tint, [255, 255, 255], 0.6), 1, 0.96));
    G.addColorStop(0.5, c(tint, 0.95, 0.86));
    G.addColorStop(1, c(mix(tint, [30, 20, 60], 0.3), 0.95, 0.76));
    form(g, `M0 ${-long}l-1 1.2l2 0Z`, c(tint, 0.95, 0.8), 0.3);
    disc(g, 0, cy, r, G, 0.4, r * 1.18);
  }, turn);
  /** Paper that sinks between `from` and `to`, `n` pieces for every hundred units, while `t` runs from 0 to `takes` seconds. Each has its own time and turns as it falls. */
  const confetti = (g: Pen, from: number, to: number, t: number, takes: number, n = 40, high = 110, foot = 0, seed = 7) => {
    if (t <= 0 || t >= takes) return;
    const q = seeded(seed);
    for (let i = 0; i < ((to - from) / 100) * n; i++) {
      const [x0, late, fast, turn] = [from + q() * (to - from), q(), 0.55 + q() * 0.4, q()];
      const u = (t / takes - late * 0.4) / (fast * 0.6);
      if (u <= 0 || u >= 1) continue;
      const [x, y] = [x0 + Math.sin(u * 9 + turn * TAU) * 5, foot - high * (1 - u ** 0.85)];
      const flat = Math.cos(u * 26 + turn * TAU);
      g.fillStyle = shine(PAPER[i % 6], (light ? 0.95 : 0.9) * smooth(u * 8) * smooth((1 - u) * 8));
      g.beginPath();
      g.ellipse(x, y, 1.15, Math.max(0.22, Math.abs(flat) * 1.15), turn * 3 + u * 4, 0, TAU);
      g.fill();
    }
  };
  /** Paper that lies where it fell. */
  const strewn = (g: Pen, from: number, to: number, top: (x: number) => number, n = 30, seed = 3) => {
    const q = seeded(seed);
    for (let i = 0; i < ((to - from) / 100) * n; i++) {
      const x = from + q() * (to - from);
      disc(g, x, top(x) + q() * 2, 1, c(PAPER[Math.floor(q() * 6)], 0.94, 0.76), 0, 0.42, q() * 0.6 - 0.3);
    }
  };
  /** A paper streamer in curls from one place to another. `u` is how much of it has flown. */
  const streamer = (g: Pen, [x1, y1]: readonly [number, number], [x2, y2]: readonly [number, number], tint: Rgb, { slack = 6, curls = 6, u = 1, width = 1.1 } = {}) => {
    if (u <= 0) return;
    const steps = Math.ceil(44 * u);
    let d = "";
    for (let i = 0; i <= steps; i++) {
      const v = (i / 44) * 1;
      const a = v * curls * TAU;
      d += `${i ? "L" : "M"}${(x1 + (x2 - x1) * v + Math.sin(a) * 1.8).toFixed(1)} ${(y1 + (y2 - y1) * v + slack * 4 * v * (1 - v) + Math.cos(a) * 1.8).toFixed(1)}`;
    }
    draw(g, d, width, c(tint, 0.94, 0.84));
  };
  /** One thin circle of sparks round a small star. `p` is its age, from 0 to 1. */
  const ring = (g: Pen, x: number, y: number, r: number, p: number, tint: Rgb) => {
    const [open, alive] = [1 - (1 - p) ** 2.8, smooth((1 - p) * 2)];
    glow(g, x, y, r * 1.7, tint, 0.34 * alive * smooth(p * 5.4));
    for (const [far, n, size, ink2] of [[1, 26, 0.95, tint], [0.4, 9, 0.7, ink.cream]] as const) for (let i = 0; i < n; i++) {
      const a = ((i + 0.5 * far) / n) * TAU;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const [d, tail] = [r * far * open, r * far * Math.max(0, open - 0.24 * (1 - p))];
      const sinks = p * p * r * 0.3;
      draw(g, `M${(x + cos * tail).toFixed(1)} ${(y + sin * tail + sinks * 0.8).toFixed(1)}L${(x + cos * d).toFixed(1)} ${(y + sin * d + sinks).toFixed(1)}`, 0.65, shine(ink2, 0.75 * alive));
      disc(g, x + cos * d, y + sin * d + sinks, size * (0.3 + 0.7 * open) * (0.6 + 0.4 * alive), shine(mix(ink2, [255, 255, 255], 0.55), alive * (0.75 + 0.25 * Math.sin(p * 40 + i * 2.3))), 0);
    }
  };
  /** Few thick branches that hang down like those of a palm. */
  const palm = (g: Pen, x: number, y: number, r: number, p: number, tint: Rgb, seed: number) => {
    const q = seeded(seed);
    const [open, alive] = [1 - (1 - p) ** 2.4, smooth((1 - p) * 1.8)];
    glow(g, x, y, r * 1.7, tint, 0.34 * alive * smooth(p * 5.4));
    for (let i = 0; i < 11; i++) {
      const a = -Math.PI / 2 + ((i - 5) / 5) * 2 + (q() - 0.5) * 0.2;
      const far = r * (0.86 + q() * 0.24);
      const on = (v: number) => [x + Math.cos(a) * far * v, y + Math.sin(a) * far * v * 0.8 + v * v * r * (0.34 + p * 0.5)] as const;
      const from = Math.max(0, open - 0.7 * (1 - p * 0.6));
      // A branch is thin where it began, and thick and bright where it is now.
      const along = Array.from({ length: 9 }, (_, k) => on(from + ((open - from) * k) / 8));
      const G = g.createLinearGradient(...along[0], ...along[8]);
      for (const [share, white, k] of [[0, 0, 0], [0.5, 0.1, 0.5], [1, 0.75, 1]] as const) G.addColorStop(share, shine(mix(tint, [255, 250, 226], white), alive * k));
      const half = (k: number) => 0.12 + (k / 8) ** 1.5 * (0.5 + r * 0.022);
      const side = (way: number) => along.map(([ax, ay], k) => `${(ax + Math.sin(a) * half(k) * way).toFixed(2)} ${(ay - Math.cos(a) * half(k) * way + half(k) * way * 0.4).toFixed(2)}`);
      form(g, `M${side(1).join("L")}L${side(-1).reverse().join("L")}Z`, G, 0);
      disc(g, ...along[8], 0.6 + r * 0.02, shine(mix([255, 248, 226], tint, p), alive), 0);
    }
  };
  /** By day the sparks of a ring are short curls of smoke, that widen and sink. */
  const smokeRing = (g: Pen, x: number, y: number, r: number, p: number, tint: Rgb) => {
    const [open, stays] = [1 - (1 - p) ** 2.6, smooth((1 - p) * 1.8)];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      const on = (v: number, turn: number) => `${(x + Math.cos(a + turn) * r * open * v).toFixed(1)} ${(y + Math.sin(a + turn) * r * open * v + p * p * r * (0.3 + v * 0.3)).toFixed(1)}`;
      draw(g, `M${on(0.5 + p * 0.14, 0)}Q${on(0.8, 0.02 + p * 0.1)} ${on(1, 0.05 + p * 0.3)}`, 0.8 + p * 0.9, shine(i % 2 ? tint : mix(tint, [255, 255, 255], 0.36), 0.85 * stays));
    }
  };
  /** A rocket that goes up from x, y and opens at `to`: `u` runs from 0 to 1, and it bursts in the middle of that. By day it leaves ribbons of coloured smoke. */
  const rocket = (g: Pen, [x, y]: readonly [number, number], [tx, ty]: readonly [number, number], r: number, u: number, tint: Rgb, seed = 5, kind: Bloom = "burst") => {
    if (u <= 0 || u >= 1) return;
    if (u < 0.3) {
      const v = 1 - (1 - u / 0.3) ** 1.8;
      const on = (w: number) => [x + (tx - x) * w, y + (ty - y) * w] as const;
      const [a, b] = [on(Math.max(0, v - 0.22)), on(v)];
      const G = g.createLinearGradient(...a, ...b);
      G.addColorStop(0, shine(ink.gold, 0));
      G.addColorStop(1, light ? shine([190, 130, 40], 0.9) : "rgba(255,236,190,.95)");
      draw(g, `M${a[0]} ${a[1]}L${b[0]} ${b[1]}`, 1.1, G);
      return;
    }
    const p = (u - 0.3) / 0.7;
    if (!light) {
      if (kind === "ring") ring(g, tx, ty, r, p, tint);
      else if (kind === "palm") palm(g, tx, ty, r, p, tint, seed);
      else burst(g, tx, ty, r, p, tint, seed);
      return;
    }
    if (kind === "ring") smokeRing(g, tx, ty, r, p, tint);
    // A light would be lost up there by day: thin ribbons of smoke, and a small parachute that takes its time.
    const q = seeded(seed);
    const [opens, stays] = [1 - (1 - p) ** 2.4, smooth((1 - p) * 2.2)];
    for (let i = 0; i < (kind === "ring" ? 0 : 7); i++) {
      const [a, far] = [-Math.PI * (0.06 + (0.88 * (i + q() * 0.5)) / 6.5), r * (0.8 + q() * 0.35)];
      const on = (w: number) => `${(tx + Math.cos(a) * far * w + Math.sin(w * 7 + i) * r * 0.03).toFixed(1)} ${(ty + Math.sin(a) * far * 0.75 * w + w * w * r * (0.5 + p * 0.5)).toFixed(1)}`;
      const from = Math.max(0, p - 0.5) * 1.4;
      draw(g, `M${on(from * opens)}${[0.25, 0.5, 0.75, 1].map((w) => `L${on((from + (1 - from) * w) * opens)}`).join("")}`, 0.7, shine(i % 2 ? tint : mix(tint, [255, 255, 255], 0.4), 0.85 * stays));
    }
    const wide = Math.max(1.7, r * 0.13);
    g.globalAlpha = smooth(p * 6) * smooth((1 - p) * 6);
    at(g, tx + Math.sin(p * 5 + seed) * 2, ty - r * 0.3 + p * r * 1.5, wide, () => {
      form(g, "M-1 0C-1-1.3 1-1.3 1 0Q.5-.3 0 0Q-.5-.3-1 0Z", c(tint, 1), 0.1);
      draw(g, "M-1 0L0 1.5L1 0M0 0L0 1.5", 0.1);
      disc(g, 0, 1.6, 0.26, c(ink.gold, 1), 0);
    }, Math.sin(p * 9 + seed) * 0.16);
    g.globalAlpha = 1;
  };
  /** The burning end of a sparkler, `r` wide. */
  const sparkler = (g: Pen, x: number, y: number, r: number, t: number, k = 1) => {
    if (k < 0.03) return;
    const q = seeded(Math.floor(t * 14) + Math.round(x));
    if (!light) glow(g, x, y, r * 4, [255, 220, 150], 0.5 * k);
    for (let i = 0; i < 12; i++) {
      const [a, far] = [((i + q()) / 12) * TAU, r * (0.4 + q() * 0.7) * k];
      draw(g, `M${(x + Math.cos(a) * r * 0.2).toFixed(1)} ${(y + Math.sin(a) * r * 0.2).toFixed(1)}L${(x + Math.cos(a) * far).toFixed(1)} ${(y + Math.sin(a) * far).toFixed(1)}`, 0.5, light ? "rgba(206,140,30,.9)" : "rgba(255,232,176,.9)");
    }
    disc(g, x, y, r * 0.22, light ? "rgb(232,170,60)" : "rgb(255,248,224)", 0);
  };
  /** A lamp on an iron post, `h` high; `on` is how much of its light there is. */
  const lampPost = (g: Pen, x: number, y: number, h: number, on = 1) => at(g, x, y, h / 34, () => {
    if (!light && on > 0) {
      things.pool(g, 0, 0.5, 34, ink.lamp, 0.5 * on, 5);
      glow(g, 0, -29, 26, ink.lamp, 0.5 * on);
    }
    draw(g, "M0 0L0-24M-3 0L3 0M-2.6-20L2.6-20", 1.3, c(ink.iron, 0.9, 0.7));
    form(g, "M-2.6-24L2.6-24L3.6-31L-3.6-31Z", light ? c(ink.cream, 0.7) : `rgb(${mix([70, 76, 116], [255, 224, 156], on).map(Math.round)})`, 0.6);
    form(g, "M-4.6-31L0-35L4.6-31Z", c(ink.iron, 0.9, 0.7), 0.5);
  });
  /** Letters or numbers on paper, `size` high. */
  const words = (g: Pen, text: string, x: number, y: number, size: number, colour: string, weight = 800) => pens.label(g, text, x, y, size, colour, `${weight} {} ui-rounded, system-ui, sans-serif`);
  /** A front with rows of windows: whose light is on is up to `lit` (0 to 1). */
  const front = (g: Pen, x: number, w: number, h: number, tint: Rgb, seed: number, lit = 0.6, k = 1) => {
    plate(g, x, -h, w, h, 0.4, c(tint, 0.66 * k, 0.4 * k), 0.4);
    const q = seeded(seed);
    const n = Math.max(2, Math.floor(w / 10));
    for (let y = -h + 7; y < -14; y += 13) for (let i = 0; i < n; i++) window(g, x + ((i + 0.5) * w) / n - 2.2, y, 4.4, 7, q() < lit ? 0.9 * k : 0.04);
    box(g, x - 1, -h - 1.4, w + 2, 2, c(tint, 0.84 * k, 0.5 * k));
  };
  return { ...paint, ...things, window, ink, PAPER, guests, flags, balloon, confetti, strewn, streamer, rocket, sparkler, lampPost, words, front };
}
export type Midnight = ReturnType<typeof midnight>;
