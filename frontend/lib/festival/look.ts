import type { OwnChoices } from "../themeOptions";
import { lampIsOn, type Hour } from "./hour";

/**
 * What every festival drawing starts from: the page's own ground colour, moved a little towards an ink, so a drawing
 * belongs to whichever theme the reader has. All of it is flat canvas drawing; there are no image files.
 */
export type Pen = CanvasRenderingContext2D;
export type Rgb = readonly number[];
/** A repeatable stream of numbers from 0 to 1: the same seed draws the same picture on every visit. */
export type Rand = () => number;
/** A part of the page, in page pixels; `r` is its corner radius. */
export type Box = { x: number; y: number; w: number; h: number; r: number };

export type Look = {
  light: boolean;
  /** Sharpness of the canvases, so a shadow's blur (which ignores the pen's scale) can be sized. */
  dpr: number;
  ground: string;
  /** The reader's hour, for Home's scene and the picture beside a title, whose sky and lamps follow it. Everywhere else it is plain day or night. */
  hour: Hour;
  /** Whether the lamp or window at `place` is on: any number of its own, such as its x. They come on one by one. */
  isLit: (place: number) => boolean;
  /** How many posts and wiki pages this reader has finished, for a scene that grows with them. */
  finished: number;
  /** The series among them that are finished whole, and how many posts those have together. Only fetched for a scene that asks. */
  series: { finished: number; posts: number };
  /** What the owner set differently among the theme's own options; `ownOf` reads it. */
  own: OwnChoices;
  /** The ground moved `amount` (0 to 1) towards `ink`. */
  tone: (amount: number, ink?: Rgb) => string;
};

/** What a drawing is told about the reader and their page. */
export type ReaderLook = Pick<Look, "light" | "hour" | "finished" | "series" | "own">;

export const TAU = Math.PI * 2;

/** The same look at another hour. */
export const atHour = (look: Omit<Look, "hour" | "isLit">, hour: Hour): Look => ({ ...look, hour, isLit: (place) => lampIsOn(hour, place) });

export function lookOf(ground: Rgb, dpr: number, { light, hour, finished, series, own }: ReaderLook): Look {
  const ownInk: Rgb = light ? [38, 48, 72] : [196, 208, 232];
  const look = {
    light,
    dpr,
    ground: `rgb(${ground.join()})`,
    finished,
    series,
    own,
    tone: (amount: number, ink = ownInk) => `rgb(${ground.map((v, i) => Math.round(v + (ink[i] - v) * amount)).join()})`,
  };
  return atHour(look, hour);
}

/** mulberry32. */
export function seeded(seed: number): Rand {
  let s = seed;
  return () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 0 to 1 with a soft start and end; anything outside is held at the ends. */
export const smooth = (u: number) => (u <= 0 ? 0 : u >= 1 ? 1 : u * u * (3 - 2 * u));

/** Lamplight on something: strongest at x, y and gone at `R`. */
export function glow(g: Pen, x: number, y: number, R: number, ink: Rgb, alpha: number) {
  const G = g.createRadialGradient(x, y, 0, x, y, R);
  G.addColorStop(0, `rgba(${ink},${alpha})`);
  G.addColorStop(1, `rgba(${ink},0)`);
  g.fillStyle = G;
  g.fillRect(x - R, y - R, R * 2, R * 2);
}

/** A spot with no edge, `a` by `b`: full in the middle, fading out half as far again. `colour` is one that `tone` made, or the ground. */
export function haze(g: Pen, x: number, y: number, a: number, b: number, turn: number, colour: string, alpha: number) {
  const at = (share: number) => `rgba(${colour.slice(4, -1)},${alpha * share})`;
  const G = g.createRadialGradient(0, 0, 0, 0, 0, 1.5);
  for (let i = 0; i <= 6; i++) G.addColorStop(i / 6, at(1 - smooth((i / 6 - 0.2) / 0.8)));
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(a, b);
  g.fillStyle = G;
  g.fillRect(-1.5, -1.5, 3, 3);
  g.restore();
}
