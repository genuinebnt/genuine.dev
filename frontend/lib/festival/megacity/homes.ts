import { TAU, seeded, type Pen, type Rgb } from "../look";
import type { Mega } from "./inks";

/** One home of a living block: where it is, whether somebody is in, and whether they have come out. `seed` says who lives there. */
export type Home = { x: number; y: number; w: number; h: number; seed: number; isIn: boolean; isOut?: boolean };

/** The homes of a living block, stacked by the hundred: no two are alike, because no two people are. */
export function megaHomes(mega: Mega) {
  const { light, ink, pick, c, box } = mega;
  const WARM: readonly Rgb[] = [ink.lamp, [255, 226, 176], [255, 176, 112], ink.cyan, [255, 214, 150], ink.violet];
  const CLOTHES: readonly Rgb[] = [ink.sign, ink.red, ink.cyan, ink.cloth, ink.green, ink.violet];
  const shade = pick("rgba(40,50,74,.3)", "rgba(3,6,12,.62)");
  const iron = c(ink.line, 0.62, 0.44);

  /** Somebody `s` tall, their feet at x, y: small enough that a head and a coat say it all. */
  const person = (g: Pen, x: number, y: number, s: number, coat: Rgb, arm = 0) => {
    const dark = c(ink.line, 0.9, 0.16);
    box(g, x - s * 0.13, y - s * 0.42, s * 0.11, s * 0.42, dark);
    box(g, x + s * 0.03, y - s * 0.42, s * 0.11, s * 0.42, dark);
    g.fillStyle = c(coat, 0.9, 0.82);
    g.beginPath();
    g.roundRect(x - s * 0.17, y - s * 0.8, s * 0.34, s * 0.46, s * 0.1);
    g.fill();
    if (arm) {
      g.strokeStyle = c(coat, 0.9, 0.82);
      g.lineWidth = s * 0.1;
      g.beginPath();
      g.moveTo(x + s * 0.12 * Math.sign(arm), y - s * 0.7);
      g.lineTo(x + s * 0.34 * Math.sign(arm), y - s * (0.7 + Math.abs(arm) * 0.24));
      g.stroke();
    }
    g.fillStyle = c(ink.skin, 0.95, 0.9);
    g.beginPath();
    g.arc(x, y - s * 0.89, s * 0.115, 0, TAU);
    g.fill();
    g.fillStyle = dark;
    g.beginPath();
    g.arc(x, y - s * 0.92, s * 0.12, Math.PI, TAU);
    g.fill();
  };
  const washing = (g: Pen, x: number, y: number, w: number, h: number, q: () => number) => {
    g.strokeStyle = iron;
    g.lineWidth = 0.35;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + w / 2, y + h * 0.16, x + w, y);
    g.stroke();
    for (let u = 0.06 * w; u < w * 0.88; u += h * (0.34 + q() * 0.2)) {
      const wide = h * (0.22 + q() * 0.12);
      box(g, x + u, y + h * 0.05, wide, h * (0.26 + q() * 0.24), c(CLOTHES[Math.floor(q() * CLOTHES.length)], 0.8, 0.62));
    }
  };
  const plant = (g: Pen, x: number, y: number, s: number, q: () => number) => {
    box(g, x - s * 0.22, y - s * 0.3, s * 0.44, s * 0.3, c(ink.rust, 0.85, 0.7));
    g.fillStyle = c(ink.green, 0.85, 0.62);
    g.fillRect(x - s * 0.03, y - s * 0.6, s * 0.06, s * 0.32);
    g.fillRect(x - s * 0.18, y - s * 0.38, s * 0.36, s * 0.09);
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(x + (q() - 0.5) * s * 0.5, y - s * (0.45 + q() * 0.4), s * 0.2, s * 0.13, q() * 3, 0, TAU);
      g.fill();
    }
  };
  /** The box of an air conditioner on the wall. */
  const cooler = (g: Pen, x: number, y: number, s: number) => {
    box(g, x, y, s * 1.3, s * 0.9, c(ink.cloth, 0.86, 0.42));
    g.fillStyle = shade;
    g.beginPath();
    g.arc(x + s * 0.5, y + s * 0.45, s * 0.3, 0, TAU);
    g.fill();
  };

  /** A home seen from the front: a deep balcony, the room behind it, and what they keep outside. */
  const home = (g: Pen, { x, y, w, h, seed, isIn, isOut = false }: Home) => {
    const q = seeded(seed);
    const warm = WARM[Math.floor(q() * WARM.length)];
    box(g, x, y, w, h, shade);
    // Door and window, with the light that comes out of them.
    const [from, wide] = [x + w * (0.1 + q() * 0.16), w * (0.46 + q() * 0.26)];
    const top = y + h * 0.16;
    box(g, from, top, wide, h * 0.84, isIn ? `rgba(${warm},${pick(0.95, 0.85)})` : pick("rgba(255,255,255,.5)", "rgba(120,160,200,.1)"));
    if (isIn) {
      if (!light) {
        g.fillStyle = `rgba(${warm},.13)`;
        g.fillRect(x, y, w, h);
      }
      const kind = Math.floor(q() * 4);
      g.fillStyle = pick("rgba(120,70,30,.5)", "rgba(30,18,20,.62)");
      if (kind === 0) for (let v = 0; v < 3; v++) g.fillRect(from, top + h * (0.08 + v * 0.13), wide, h * 0.05);
      else if (kind === 1) g.fillRect(from, top, wide * 0.32, h * 0.84);
      else if (kind === 2) g.fillRect(from + wide * 0.48, top, wide * 0.06, h * 0.84);
    }
    g.fillStyle = iron;
    g.fillRect(from + wide, top, Math.max(0.3, w * 0.03), h * 0.84);
    const [outside, side] = [q(), x + w * (q() < 0.5 ? 0.16 : 0.84)];
    if (outside < 0.24) washing(g, x + w * 0.06, y + h * 0.2, w * 0.88, h, q);
    else if (outside < 0.46) plant(g, side, y + h, h * 0.62, q);
    else if (outside < 0.62) cooler(g, side - h * 0.2, y + h * 0.12, h * 0.34);
    if (isOut) person(g, x + w * (0.3 + q() * 0.4), y + h * 0.98, h * 0.62, CLOTHES[Math.floor(q() * CLOTHES.length)]);
    // The rail in front: bars, a solid front, or cloth somebody has tied to it.
    const rail = y + h * 0.66;
    if (q() < 0.42) box(g, x, rail, w, h * 0.34, c(q() < 0.3 ? CLOTHES[Math.floor(q() * CLOTHES.length)] : ink.steel, 0.62, 0.34));
    else {
      g.fillStyle = iron;
      g.fillRect(x, rail, w, Math.max(0.3, h * 0.05));
      for (let u = 0; u < w; u += h * 0.17) g.fillRect(x + u, rail, Math.max(0.2, h * 0.025), h * 0.34);
    }
  };
  return { home, person, washing, plant, cooler, CLOTHES, WARM };
}
export type Homes = ReturnType<typeof megaHomes>;
