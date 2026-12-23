import type { Box, Look, Pen } from "./look";

/** The parts of a page a festival rests on, stands on or redraws. */
export type PartKind = "card" | "tile" | "button" | "numeral" | "rule" | "ring" | "tools" | "bar" | "avatar" | "mark";

export type Part = {
  kind: PartKind;
  element: HTMLElement;
  /** Its own box, with x and y at 0: a drawing never needs to know where on the page the part is. */
  box: Box;
  /** Which of its kind it is, so neighbours do not look alike. */
  index: number;
  /** Where its left edge falls on the scene's sheet (see `SCENE`), for light that comes from the scene. */
  sheetX: number;
  /** 0 to 1, for a progress ring. */
  share: number;
  /** Whether a stretch of it holds no words, for what hangs into a card. */
  isEmpty: (area: Area) => boolean;
};

export type Area = { x: number; y: number; w: number; h: number };

/** One drawing: `area` is the canvas it needs, measured from the part's top left corner. */
export type Drawing = {
  area: Area;
  still?: (g: Pen) => void;
  /** `t` is seconds into the costume's loop. */
  move?: (g: Pen, t: number) => void;
  /**
   * What happens when a reader points at the part. `away` goes from 0 to 1 while they do and back again after; `since`
   * is the seconds since they first did. It is drawn in place of `still` until both have run out.
   */
  touched?: { area: Area; lasts: number; draw: (g: Pen, away: number, since: number) => void };
};

/** The page's empty places, in window pixels: nothing may drift over words. */
export type Air = {
  w: number;
  h: number;
  /** The width of the page's own margins. */
  left: number;
  right: number;
  /** Whether a point is clear. `nearScene` says whether that is because the scene is behind it, not a margin. */
  clear: (x: number, y: number) => false | "margin" | "scene";
};

export type Footer = {
  w: number;
  /** The newsletter field, and the timeline's bars (one for each day, standing on `ground`), from the footer's top edge. */
  field: Box | null;
  bars: Box[];
  ground: number;
};

/** One festival, drawn for one look. Everything in it keeps still when `moving` is off, and nothing is left hanging in the air. */
export type Costume = {
  /** Seconds until everything is back where it began. */
  period: number;
  /** Room for what grows out of the header's avatar, as a CSS margin. */
  avatarMargin?: string;
  /** Home's corner, back to front; every layer covers the whole of `SCENE`. */
  scene: Omit<Drawing, "area" | "touched">[];
  /** Home's other corner, at the left edge. */
  corner?: Drawing;
  /** What hangs from the header over Home, from the header's bottom edge. */
  fromHeader?: Drawing;
  dress: (part: Part) => Drawing | null;
  footer: (footer: Footer) => Drawing[];
  air: (g: Pen, t: number, air: Air) => void;
};

export type MakeCostume = (look: Look, moving: boolean) => Costume;

/** A strip along the top edge of a part: `above` over it and `below` down its front. */
export const edge = (box: Box, above: number, below: number): Area => ({ x: 0, y: -above, w: box.w, h: above + below });
/** The whole part, and `by` around it. */
export const around = (box: Box, by: number): Area => ({ x: -by, y: -by, w: box.w + by * 2, h: box.h + by * 2 });
/** The same drawing at another size, still measured from the same corner. */
export function scaled({ area, still, move }: Drawing, scale: number): Drawing {
  const at = <T extends unknown[]>(draw: (g: Pen, ...rest: T) => void) => (g: Pen, ...rest: T) => {
    g.save();
    g.scale(scale, scale);
    draw(g, ...rest);
    g.restore();
  };
  return { area: { x: area.x * scale, y: area.y * scale, w: area.w * scale, h: area.h * scale }, still: still && at(still), move: move && at(move) };
}
