import { glow, seeded, type Pen, type Rgb } from "../look";
import type { Mega } from "./inks";

/** The megacity seen small: towers a finger high, for the edges of the page and for what is far away behind a place. */
export function smallCity({ look, light, ink, pick, c, box, shine, pens }: Mega) {
  const { isLit } = look;
  const { form, draw, disc, plate, lamp } = pens;
  const LAMPS: readonly Rgb[] = [ink.lamp, ink.lamp, ink.cyan, ink.lamp, ink.glare];

  /** One tower with its foot at x, 0, as a dark body with a light side. `k` is how much of it there is through the haze. */
  const tower = (g: Pen, x: number, w: number, h: number, seed: number, k = 1) => {
    const q = seeded(seed);
    const G = g.createLinearGradient(0, -h, 0, 0);
    G.addColorStop(0, c(ink.steel, 0.84 * k, 0.36 * k));
    G.addColorStop(1, c(pick(ink.steel, ink.smog), 0.56 * k, 0.34 * k));
    const step = q() < 0.5 && h > 24 ? 0.16 + q() * 0.14 : 0;
    g.fillStyle = G;
    g.fillRect(x, -h * (1 - step), w, h * (1 - step));
    if (step) g.fillRect(x + w * 0.2, -h, w * 0.6, h * step + 1);
    box(g, x + w * 0.72, -h * (1 - step), w * 0.28, h * (1 - step), shine([8, 12, 26], light ? 0.1 : 0.22));
    const [dx, dy] = [Math.max(2.2, w / 5), 3.4];
    for (let u = 1.2; u < w - 1.6; u += dx) for (let y = -h * (1 - step) + 2.4; y < -2; y += dy) {
      const [there, tint] = [q(), LAMPS[Math.floor(q() * LAMPS.length)]];
      if (there > 0.62) continue;
      const isOn = there < 0.4 && isLit(Math.round(u * 7 + y * 3 + seed));
      box(g, x + u, y, dx * 0.56, 1.5, isOn ? shine(light ? [255, 196, 92] : tint, (light ? 0.95 : 0.5 + there) * k) : shine(light ? ink.line : [0, 0, 0], (light ? 0.24 : 0.3) * k));
    }
    if (h > 30 && q() < 0.7) {
      const top = 4 + q() * 8;
      draw(g, `M${x + w * 0.5} ${-h}l0 ${-top}`, 0.7, c(ink.line, 0.7 * k, 0.5 * k));
      lamp(g, x + w * 0.5, -h - top, 0.9, ink.red, k, 6);
    }
  };
  /** Towers from `x`, `w` wide, whose height `at1` says for each share of the way. */
  const skyline = (g: Pen, x: number, w: number, seed: number, high: (u: number) => number, k: number) => {
    const q = seeded(seed);
    for (let u = 0; u < w; ) {
      const wide = 6 + q() * 13;
      const h = high(Math.min(1, (u + wide / 2) / w)) * (0.4 + q() * 0.7);
      if (h > 3) tower(g, x + u, wide, h, seed + Math.round(u), k);
      u += wide + (q() < 0.3 ? 3 + q() * 8 : 0.6);
    }
  };
  /** One car of the line that runs on a beam: `w` wide, and 8 high for 26. */
  const coach = (g: Pen, x: number, y: number, w: number, isFirst: boolean) => {
    const h = w * 0.3;
    g.beginPath();
    g.roundRect(x, y - h, w, h, isFirst ? [1.4, h * 0.8, 1.2, 1.4] : 1.4);
    g.fillStyle = c(ink.cloth, 0.96, 0.62);
    g.fill();
    g.strokeStyle = pens.line;
    g.lineWidth = 0.5;
    g.stroke();
    for (let u = 0.1; u < (isFirst ? 0.7 : 0.88); u += 0.2) box(g, x + w * u, y - h * 0.8, w * 0.13, h * 0.36, light ? c(ink.line, 0.66) : "#ffdca0");
    box(g, x, y - h * 0.28, w, h * 0.13, c(ink.red, 0.92, 0.8));
  };
  const train = (g: Pen, x: number, y: number, w: number, cars: number) => {
    if (!light) glow(g, x + (w + 1) * cars, y - 3, 14, [255, 244, 214], 0.5);
    for (let i = 0; i < cars; i++) coach(g, x + i * (w + 0.8), y, w, i === cars - 1);
  };
  /** The foot of the lift to orbit, `h` high, and as much of its line as `up` says. */
  const orbitLift = (g: Pen, x: number, h: number, up: number) => {
    const line = g.createLinearGradient(0, -h - up, 0, -h);
    line.addColorStop(0, shine(light ? ink.steel : [255, 232, 206], 0));
    line.addColorStop(0.5, shine(light ? ink.steel : [255, 232, 206], 0.8));
    line.addColorStop(1, shine(light ? ink.steel : [255, 232, 206], 0.95));
    draw(g, `M${x} ${-h}l0 ${-up}`, 0.9, line);
    for (const [half, narrow, foot, head] of [[1, 0.8, 0, 0.26], [0.7, 0.5, 0.26, 0.54], [0.4, 0.2, 0.54, 0.82], [0.14, 0.06, 0.82, 1]]) {
      form(g, `M${x - half * h} ${-foot * h}L${x - narrow * h} ${-head * h}L${x + narrow * h} ${-head * h}L${x + half * h} ${-foot * h}Z`, c(ink.steel, 0.84 - foot * 0.2, 0.34 + foot * 0.14), 0.4);
      for (let y = foot * h + 2; y < head * h - 1; y += 3) for (let u = -narrow * h + 1.4; u < narrow * h - 1; u += 3) box(g, x + u, -y - 1, 1.3, 1.2, isLit(Math.round(u * 5 + y)) ? shine(light ? [255, 196, 92] : ink.lamp, 0.85) : shine(light ? [36, 48, 76] : ink.line, 0.4));
      // Every step of it is a terrace, with a rail and a light at its ends.
      box(g, x - half * h - 0.8, -foot * h - 0.9, half * h * 2 + 1.6, 1, c(ink.cloth, 0.9, 0.5));
      for (const side of [-1, 1]) if (foot) box(g, x + side * half * h - 0.5, -foot * h - 2.6, 1, 1.8, `rgb(${ink.red})`);
    }
    plate(g, x - 3.4, -5, 6.8, 5, 0.6, light ? "rgb(255,224,150)" : `rgb(${ink.lamp})`, 0.4);
    if (!light) glow(g, x, -h * 0.6, h * 1.3, ink.glare, 0.26);
  };
  /** A desert's hill line, `high` at most, from x and `w` wide. Its colour comes with its height. */
  const dunes = (g: Pen, x: number, w: number, high: number, seed: number, colour: string | CanvasGradient) => {
    g.fillStyle = colour;
    g.beginPath();
    g.moveTo(x, 1);
    for (let u = 0; u <= w; u += 5) {
      const v = u / w;
      g.lineTo(x + u, -high * Math.sin(Math.PI * v) ** 0.7 * (0.5 + 0.3 * Math.sin(v * 9 + seed) + 0.2 * Math.sin(v * 23 + seed * 2)));
    }
    g.lineTo(x + w, 1);
    g.fill();
  };
  const cactus = (g: Pen, x: number, y: number, s: number) => {
    for (const [width, colour] of [[4.4 * s, pens.line], [3.3 * s, c(ink.green, 0.7, 0.44)]] as const) draw(g, `M${x} ${y}l0 ${-18 * s}M${x} ${y - 7 * s}l${-6 * s} 0l0 ${-6 * s}M${x} ${y - 10 * s}l${6 * s} 0l0 ${-5 * s}`, width, colour);
    disc(g, x, y - 20.4 * s, 1.5 * s, c(ink.red, 0.9, 0.76), 0.3);
  };
  return { tower, skyline, train, orbitLift, dunes, cactus };
}
