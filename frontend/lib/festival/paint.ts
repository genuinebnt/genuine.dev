import { kit } from "./kit";
import { TAU, seeded, smooth, type Look, type Pen, type Rgb } from "./look";

/** One colour between two others. */
export const mix = (a: Rgb, b: Rgb, share: number): Rgb => a.map((v, i) => v + (b[i] - v) * share);

/** How far left a picture beside a title can go. What is counted from there stands where it stands, however much of the picture is seen. */
export const FARTHEST = -900;
/** Up to here a picture is painted: it fades out just under it (`vista.ts`). */
const TOP = -126;

/** What a picture is painted with: the pens of `kit`, and colours that are day's or night's by themselves. */
export function paints(look: Look, line: Rgb) {
  const { light, tone } = look;
  const pens = kit(look, line);
  const pick = <T>(day: T, night: T): T => (light ? day : night);
  /** A colour on this page: `day` and `night` are how much of it there is. */
  const c = (colour: Rgb, day = 0.8, night = day) => tone(light ? day : night, colour);
  /** Light of a colour: by day it is paint. */
  const shine = (colour: Rgb, alpha: number) => `rgba(${colour.map(Math.round)},${alpha})`;
  const box = (g: Pen, x: number, y: number, w: number, h: number, colour: string | CanvasGradient) => {
    g.fillStyle = colour;
    g.fillRect(x, y, w, h);
  };
  /** Colour that changes from the height `y1` to `y2`: how strong it is at each share of the way. */
  const upright = (g: Pen, y1: number, y2: number, colour: Rgb, strengths: readonly (readonly [at: number, alpha: number])[]) => {
    const G = g.createLinearGradient(0, y1, 0, y2);
    for (const [at, alpha] of strengths) G.addColorStop(at, shine(colour, alpha));
    return G;
  };
  /** The air over a picture, from its left end to its right one: `high` is the colour up there, `low` the one over the ground. By night the page itself is the dark. */
  const sky = (g: Pen, from: number, to: number, high: Rgb, low: Rgb, foot = 0, strong = 1) => {
    box(g, from, TOP, to - from, foot - TOP, upright(g, TOP, foot, high, [[0, 0.5 * strong], [0.6, 0.26 * strong], [1, 0]]));
    box(g, from, TOP, to - from, foot - TOP, upright(g, TOP, foot, low, [[0, 0], [0.4, 0.06 * strong], [1, 0.4 * strong]]));
  };
  /** Thick air over what is far away: nothing at `y1`, and `k` of it at `y2`. */
  const mist = (g: Pen, from: number, to: number, y1: number, y2: number, colour: Rgb, k = 0.8) => box(g, from, y1, to - from, y2 - y1, upright(g, y1, y2, colour, [[0, 0], [1, k]]));
  /** Land from one end to the other, down to `foot`: `top` is how high its edge is at x. */
  const land = (g: Pen, from: number, to: number, top: (x: number) => number, foot: number, colour: string | CanvasGradient, width = 0) => {
    g.beginPath();
    g.moveTo(from, foot);
    for (let x = from; x < to; x += 4) g.lineTo(x, top(x));
    g.lineTo(to, top(to));
    g.lineTo(to, foot);
    g.fillStyle = colour;
    g.fill();
    if (!width) return;
    g.beginPath();
    for (let x = from; x < to; x += 4) g.lineTo(x, top(x));
    g.strokeStyle = pens.line;
    g.lineWidth = width;
    g.stroke();
  };
  /** Stars from one end to the other, fewer low down, some of them larger. */
  const stars = (g: Pen, from: number, to: number, low = -30, colour: Rgb = [214, 222, 255], seed = 12) => {
    if (light) return;
    const q = seeded(seed);
    for (let x = FARTHEST; x < to; x += 5 + q() * 8) {
      const [up, size, strong] = [q() ** 0.7, q(), q()];
      const y = low + (TOP - low) * up;
      if (x < from) continue;
      g.fillStyle = shine(colour, (0.25 + strong * 0.55) * smooth(up * 4));
      g.beginPath();
      g.arc(x, y, 0.35 + size ** 4 * 0.8, 0, TAU);
      g.fill();
    }
  };
  return { look, light, tone, pens, pick, c, shine, box, upright, sky, mist, land, stars };
}
export type Paints = ReturnType<typeof paints>;
