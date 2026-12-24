import type { Drawing, Part } from "./costume";
import { seeded, smooth, type Pen } from "./look";

/** Draws along the site's progress line: `w` is its length, `p` how much of it is filled. The line's top edge is y 0, and nothing is taller than 13. */
export type AlongStrip = (g: Pen, w: number, p: number) => void;

/** Room over the line, and the line itself. */
const ABOVE = 22;
const LINE = 2;
/** Room before its start and after its end. A line that goes from edge to edge of the screen is clipped there (`.k-line.edge`). */
const BESIDE = 14;
const shareRead = (strip: HTMLElement) => Number(strip.style.getPropertyValue("--sp")) || 0;

/** What goes along the line with the reader. Before the first scroll there is nothing on it. */
export const onStrip =
  (draw: AlongStrip) =>
  ({ box, element }: Part): Drawing => ({
    area: { x: -BESIDE, y: -ABOVE, w: box.w + BESIDE * 2, h: ABOVE + LINE },
    replaces: true,
    follows: { element, read: shareRead, draw: (g, p) => p > 0 && draw(g, box.w, p) },
  });

/** Places along the line that stay where they are at any width: about every `gap`, each with numbers of its own. */
export function places(seed: number, w: number, gap: number, draw: (x: number, q: () => number, i: number) => void) {
  for (let i = 0; i * gap < w; i++) {
    const q = seeded(seed * 1000 + i);
    draw((i + 0.2 + q() * 0.6) * gap, q, i);
  }
}
/**
 * Where the one who travels is: at the line's end, and at the end of the page `room` before it, beside what waits there. `behind` is how
 * far their drawing reaches back from that place, so the screen's edge never cuts them at the start.
 */
export const traveller = (w: number, p: number, room = 27, behind = 12) => Math.max(behind, w * p - smooth((p - 0.9) / 0.1) * room);
/** 0 before the line's end has come to `x`, 1 once it is `over` further. */
export const passed = (x: number, tip: number, over = 14) => smooth((tip - x) / over);
