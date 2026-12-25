import { TAU, glow, type Look, type Pen, type Rgb } from "./look";

/** Outlines are written as SVG path strings, which are far shorter than the same calls. The same string gives the same path every time. */
const paths = new Map<string, Path2D>();
/** What moves is a new string in every frame, so a page left open would keep paths without end. */
const PATHS_KEPT = 4000;
function pathOf(d: string): Path2D {
  let path = paths.get(d);
  if (path) return path;
  if (paths.size >= PATHS_KEPT) paths.clear();
  paths.set(d, (path = new Path2D(d)));
  return path;
}

/** One colour over a line's whole width, as strong at each share of the way as `strengths` says. */
function alongLine(g: Pen, w: number, colour: Rgb, strengths: (readonly [number, number])[]): CanvasGradient {
  const paint = g.createLinearGradient(0, 0, w, 0);
  for (const [share, alpha] of strengths) paint.addColorStop(share, `rgba(${colour},${alpha})`);
  return paint;
}
/** The line between two sections: gone at both ends. */
export const fadingEnds = (g: Pen, w: number, colour: Rgb, alpha: number) => alongLine(g, w, colour, [[0, 0], [0.12, alpha], [0.88, alpha], [1, 0]]);
/** The ground under a footer: strongest at both ends, where the things stand, and thin behind the words. */
export const strongEnds = (g: Pen, w: number, colour: Rgb, alpha: number) => alongLine(g, w, colour, [[0, alpha], [0.24, alpha * 0.5], [0.5, alpha * 0.22], [0.76, alpha * 0.5], [1, alpha]]);

/** The same colour, seen through completely: where a wash ends. */
export const clear = (colour: string) => colour.replace("rgb(", "rgba(").replace(")", ",0)");
/** Ground that comes from nothing at `from` and is all there `over` further on, in one colour after the other. */
export const comingFrom = (g: Pen, from: number, over: number) => (colour: string) => {
  const along = g.createLinearGradient(from, 0, from + over, 0);
  along.addColorStop(0, clear(colour));
  along.addColorStop(1, colour);
  return along;
};

/** The pens one world is drawn with: every outline in `ink`, every colour moved from the page's own ground. */
export function kit(look: Look, ink: Rgb) {
  const { light, tone } = look;
  const line = tone(light ? 0.72 : 0.64, ink);
  /** A colour of the world on this page: `k` is how much of it there is. */
  const wash = (colour: Rgb, k = 0.8) => tone(light ? k : k * 0.9, colour);
  /** The same thing in the day's strength and the night's. */
  const dayNight = <T>(day: T, night: T): T => (light ? day : night);

  const form = (g: Pen, d: string, colour: string | CanvasGradient, width = 0.6) => {
    const path = pathOf(d);
    g.fillStyle = colour;
    g.fill(path);
    if (!width) return;
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke(path);
  };
  const draw = (g: Pen, d: string, width = 0.7, colour: string | CanvasGradient = line) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.stroke(pathOf(d));
  };
  /** Draws only inside an outline. */
  const inside = (g: Pen, d: string, content: () => void) => {
    g.save();
    g.clip(pathOf(d));
    content();
    g.restore();
  };
  const disc = (g: Pen, x: number, y: number, rx: number, colour: string | CanvasGradient, width = 0.5, ry = rx, turn = 0) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, turn, 0, TAU);
    g.fillStyle = colour;
    g.fill();
    if (!width) return;
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  };
  const plate = (g: Pen, x: number, y: number, w: number, h: number, r: number, colour: string | CanvasGradient, width = 0.6) => {
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fillStyle = colour;
    g.fill();
    if (!width) return;
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  };
  /** Moves the pen to x, y. A negative `s` mirrors what is drawn. */
  const at = (g: Pen, x: number, y: number, s: number, content: () => void, turn = 0) => {
    g.save();
    g.translate(x, y);
    if (turn) g.rotate(turn);
    g.scale(s, Math.abs(s));
    content();
    g.restore();
  };
  /** A small light: `on` from 0 to 1. By night it lights what is round it. */
  const lamp = (g: Pen, x: number, y: number, r: number, colour: Rgb, on = 1, reach = r * 6) => {
    if (!light && on) glow(g, x, y, reach, colour, 0.5 * on);
    g.fillStyle = on ? (light ? `rgba(${colour},${0.35 + 0.65 * on})` : `rgba(${colour.map((v) => Math.round(v + (255 - v) * 0.35))},${0.3 + 0.7 * on})`) : tone(0.3, ink);
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
  };
  /** A sheet of colour that changes from top to bottom. */
  const fall = (g: Pen, y1: number, y2: number, ...stops: string[]) => {
    const G = g.createLinearGradient(0, y1, 0, y2);
    stops.forEach((colour, i) => G.addColorStop(i / (stops.length - 1), colour));
    return G;
  };
  /** Small words on a sign: `size` is their height. */
  const label = (g: Pen, words: string, x: number, y: number, size: number, colour: string = line, font = "600 {} ui-monospace, monospace") => {
    g.font = font.replace("{}", `${size}px`);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = colour;
    g.fillText(words, x, y + size * 0.06);
  };
  return { line, wash, dayNight, form, draw, inside, disc, plate, at, lamp, fall, label };
}
export type Kit = ReturnType<typeof kit>;
