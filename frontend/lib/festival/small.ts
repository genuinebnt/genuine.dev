import { TAU, smooth, type Pen } from "./look";
import { at, line } from "./pen";

/** Closed for a moment every twenty seconds: how far the eyes are open at `t`, from 0 to 1. */
export const blinks = (t: number, first = 9) => 1 - Math.max(0, 1 - Math.abs((t % 20) - first) / 0.16);

/** From 0 to 1 and back within `long` seconds after one of these `moments` of the minute. */
export const momentOf = (t: number, moments: readonly number[], long: number, quick = 0.3) =>
  Math.max(...moments.map((when) => smooth((t - when) / quick) * (1 - smooth((t - when - long) / quick))));

/** Eyes `r` large and `open` from 0 to 1, each with a little light in it, and closed ones that smile. */
export function eyes(g: Pen, places: readonly (readonly [x: number, y: number])[], r: number, open: number, ink: string, iris?: string) {
  for (const [x, y] of places) at(g, x, y, 0, 1, () => {
    if (open < 0.2) return line(g, ink, r * 0.5, `M${-r} 0 q${r} ${r * 0.8} ${r * 2} 0`);
    g.scale(1, open);
    const round = (rx: number, ry: number, colour: string, dx = 0, dy = 0) => {
      g.fillStyle = colour;
      g.beginPath();
      g.ellipse(dx, dy, rx, ry, 0, 0, TAU);
      g.fill();
    };
    if (iris) round(r * 1.3, r * 1.3, iris);
    round(iris ? r * 0.62 : r, r * 1.12, ink);
    round(r * 0.32, r * 0.32, "#ffffff", r * 0.24, -r * 0.4);
  });
}
