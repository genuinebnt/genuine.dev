import { glow, seeded, smooth, type Pen, type Rgb } from "../look";
import type { Mega } from "./inks";
import type { Lens } from "./lens";

/** A road in the air: straight away from the eye, or across it. In metres. */
type AwayLane = { x: number; up: number; from: number; to: number; count: number; seed: number };
type CrossLane = { z: number; up: number; from: number; to: number; count: number; seed: number };

/** What flies between the towers. Everything on a lane keeps level and goes at one pace, as traffic does. */
export function megaTraffic({ light, ink, c, pick, shine }: Mega) {
  const head = pick([255, 255, 255], [226, 240, 255]);
  /** A flying car from the side: a flat wedge with a glass top and a light at each end. `w` is its length on the picture, `ray` how many of those its light goes ahead. */
  const car = (g: Pen, x: number, y: number, w: number, way: 1 | -1, body: Rgb = ink.steel, ray = 2.4) => {
    const h = Math.max(0.8, w * 0.24);
    g.fillStyle = c(body, 0.95, 0.5);
    g.beginPath();
    g.moveTo(x - (way * w) / 2, y - h * 0.7);
    g.lineTo(x - way * w * 0.1, y - h);
    g.lineTo(x + way * w * 0.2, y - h);
    g.lineTo(x + (way * w) / 2, y - h * 0.3);
    g.lineTo(x + way * w * 0.44, y);
    g.lineTo(x - (way * w) / 2, y);
    g.fill();
    if (w > 5) {
      g.fillStyle = light ? "rgba(255,255,255,.75)" : `rgba(${ink.cyan},.7)`;
      g.fillRect(x - w * 0.12, y - h * 0.86, w * 0.28, h * 0.32);
    }
    const [front, back] = [x + (way * w) / 2, x - (way * w) / 2];
    if (!light && ray) {
      const beam = g.createLinearGradient(front, 0, front + way * w * ray, 0);
      beam.addColorStop(0, `rgba(${head},.5)`);
      beam.addColorStop(1, `rgba(${head},0)`);
      g.fillStyle = beam;
      g.fillRect(Math.min(front, front + way * w * ray), y - h * 0.5, w * ray, Math.max(0.6, h * 0.3));
    }
    const lamp = Math.max(0.9, h * 0.4);
    g.fillStyle = `rgb(${light ? ink.sign : head})`;
    g.fillRect(front - lamp / 2, y - h * 0.6, lamp, lamp);
    g.fillStyle = `rgb(${ink.red})`;
    g.fillRect(back - lamp / 2, y - h * 0.6, lamp, lamp);
  };
  /** Cars that go away from us and come towards us, side by side: red lights on one side, white ones on the other. */
  const away = (g: Pen, see: Lens, { x, up, from, to, count, seed }: AwayLane, turn: number, rounds: number) => {
    const q = seeded(seed);
    for (let i = 0; i < count; i++) {
      const [start, isComing] = [(i + q() * 0.6) / count, i % 2 === 0];
      const u = (start + turn * rounds) % 1;
      const z = isComing ? to + (from - to) * u : from + (to - from) * u;
      const metre = see.metre(z);
      const [px, py] = see(x + (isComing ? 9 : -9), up, z);
      const [w, h] = [Math.max(1.1, 2.6 * metre), Math.max(0.8, 1.5 * metre)];
      g.globalAlpha = smooth(u * 12) * smooth((1 - u) * 12);
      if (w > 2.4) {
        g.fillStyle = c(ink.steel, 0.9, 0.36);
        g.beginPath();
        g.roundRect(px - w / 2, py - h, w, h, h * 0.3);
        g.fill();
      }
      const ray = isComing ? head : ink.red;
      const lamp = Math.max(0.9, h * 0.34);
      if (!light) glow(g, px, py - h * 0.4, w * 2.2, ray, isComing ? 0.5 : 0.36);
      g.fillStyle = `rgb(${light && isComing ? ink.sign : ray})`;
      if (w > 2.4) for (const side of [-1, 1]) g.fillRect(px + side * w * 0.36 - lamp / 2, py - h * 0.6, lamp, lamp);
      else g.fillRect(px - w / 2, py - h, w, h);
    }
    g.globalAlpha = 1;
  };
  const across = (g: Pen, see: Lens, { z, up, from, to, count, seed }: CrossLane, turn: number, rounds: number) => {
    const q = seeded(seed);
    const way = to > from ? 1 : -1;
    for (let i = 0; i < count; i++) {
      const u = ((i + q() * 0.7) / count + turn * rounds) % 1;
      const [x, y] = see(from + (to - from) * u, up, z);
      const long = 5.4 * (0.8 + q() * 0.6) * see.metre(z);
      car(g, x, y, Math.max(2.4, long), way, [ink.steel, ink.sign, ink.rust, ink.cloth][Math.floor(q() * 4)]);
    }
  };
  /** The elevated line: its pillars stand in the streets, and a train as long as eight blocks goes along it. */
  const pillar = pick([120, 134, 158], [44, 56, 78]);
  const rail = (g: Pen, see: Lens, { z, up, from, to }: Omit<CrossLane, "count" | "seed">) => {
    const metre = see.metre(z);
    const [x1, y] = see(from, up, z);
    const [x2] = see(to, up, z);
    const deck = Math.max(2.4, 7 * metre);
    for (let at = from; at < to; at += 210) {
      const [x] = see(at, up, z);
      const foot = see(at, 0, z)[1];
      // Down where the streets are, the air is too thick to see what it stands on.
      const G = g.createLinearGradient(0, y, 0, foot);
      G.addColorStop(0, shine(pillar, 0.95));
      G.addColorStop(1, shine(pillar, 0));
      g.fillStyle = G;
      g.beginPath();
      for (const [dx, py] of [[-3, y + deck], [3, y + deck], [1, y + deck + 3], [1, foot], [-1, foot], [-1, y + deck + 3]]) g.lineTo(x + dx, py);
      g.fill();
    }
    g.fillStyle = c(ink.steel, 0.8, 0.32);
    g.fillRect(x1, y, x2 - x1, deck);
    g.fillStyle = c(ink.line, 0.4, 0.5);
    g.fillRect(x1, y, x2 - x1, 0.5);
  };
  const train = (g: Pen, x: number, y: number, s: number, cars: number) => {
    const [long, high] = [15 * s, 3.6 * s];
    for (let i = 0; i < cars; i++) {
      const at = x - i * (long + s);
      g.fillStyle = c(pick(ink.cloth, ink.steel), 0.95, 0.46);
      g.beginPath();
      g.roundRect(at - long, y - high, long, high, i ? s * 0.5 : [s * 0.5, high * 0.8, s * 0.4, s * 0.5]);
      g.fill();
      g.fillStyle = light ? c(ink.line, 0.7) : `rgba(${ink.lamp},.95)`;
      g.fillRect(at - long + s, y - high * 0.76, long - s * (i ? 2 : 3.4), high * 0.34);
      g.fillStyle = c(ink.sign, 0.95, 0.9);
      g.fillRect(at - long, y - high * 0.26, long, Math.max(0.4, high * 0.1));
    }
    if (!light) glow(g, x, y - high * 0.4, 9 * s, head, 0.6);
  };
  return { car, away, across, rail, train };
}
export type Traffic = ReturnType<typeof megaTraffic>;
