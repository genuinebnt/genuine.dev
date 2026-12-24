import { around, type Drawing, type Part } from "../costume";
import { seeded, type Look, type Pen } from "../look";
import { at, fill } from "../pen";
import { winterInks } from "./inks";

/** From the middle of a line to the furthest print. */
const HALF = 12;
/** From one step to the next. Who walks beside somebody keeps in step: two tracks out of step look like people going every way. */
const STRIDE = 20;
const SOLE = "M7.6 0 C7.6 1.5 6.2 1.9 4.8 1.75 C3.6 1.6 3.4 1 2.6 .95 L2.6 -.95 C3.4 -1.1 3.6 -1.5 4.8 -1.55 C6.2 -1.65 7.6 -1.4 7.6 0 Z";
const HEEL = "M1.7 -1 V1 C.3 1.35 -.5 .8 -.5 0 C-.5 -.8 .3 -1.35 1.7 -1 Z";
const PAW = "M-.9 0 a1 1.15 0 1 0 2 0 a1 1.15 0 1 0 -2 0 Z M1.3 -1.35 a.55 .45 0 1 0 1.1 0 a.55 .45 0 1 0 -1.1 0 Z M1.9 -.45 a.6 .4 0 1 0 1.2 0 a.6 .4 0 1 0 -1.2 0 Z M1.9 .45 a.6 .4 0 1 0 1.2 0 a.6 .4 0 1 0 -1.2 0 Z M1.3 1.35 a.55 .45 0 1 0 1.1 0 a.55 .45 0 1 0 -1.1 0 Z";
/** A hare lands with its small feet one behind the other, and its long ones side by side in front of them. */
const HARE = "M-1 -.5 a1 .75 0 1 0 2 0 a1 .75 0 1 0 -2 0 Z M2.4 .7 a1 .75 0 1 0 2 0 a1 .75 0 1 0 -2 0 Z M5.8 -2 a2 .9 0 1 0 4 0 a2 .9 0 1 0 -4 0 Z M5.8 1.9 a2 .9 0 1 0 4 0 a2 .9 0 1 0 -4 0 Z";

/** The prints of who went through the snow: what stands in for a section's line, and what leads down a series' parts. */
export function trail(look: Look) {
  const { light, tone } = look;
  const { snow } = winterInks(look);
  /** By day the shade in a print; by night a page is dark, so there the prints are what catches the light. */
  const print = light ? tone(0.62, [112, 140, 176]) : tone(0.62, snow);

  /** Prints every `stride`, left and right in turn, `apart` from the middle. */
  const steps = (g: Pen, from: number, to: number, stride: number, off: (d: number) => number, apart: number, size: number, path: string, seed: number) => {
    const q = seeded(seed);
    for (let d = from, i = 0; d < to; d += stride, i++) {
      const side = i % 2 ? 1 : -1;
      at(g, d + (q() - 0.5) * 0.8, off(d) + side * apart + (q() - 0.5) * 0.3, side * 0.1, size, () => fill(g, print, path));
    }
  };
  const boots = (g: Pen, from: number, to: number, off: (d: number) => number, size: number, seed: number) => steps(g, from, to, STRIDE, off, 1.8 * size, size, `${SOLE} ${HEEL}`, seed);

  /** Nobody walks through snow as if along a ruler. */
  const wander = (d: number) => Math.sin(d * 0.021) * 1.8;
  /** Somebody whose dog comes along for a while, a hare, or a grown-up who is joined by a child, in turn. */
  const walkers = [
    (g: Pen, w: number) => {
      boots(g, 4, w - 8, (d) => wander(d) - 4.5, 1.2, 3);
      steps(g, w * 0.36, w * 0.68, STRIDE / 2, (d) => wander(d) + 6, 1, 0.95, PAW, 4);
    },
    (g: Pen, w: number) => steps(g, 6, w - 14, 34, wander, 0.8, 1.15, HARE, 5),
    (g: Pen, w: number) => {
      boots(g, 4, w - 8, (d) => wander(d) - 4.5, 1.2, 6);
      boots(g, 4 + STRIDE * Math.ceil((w * 0.44) / STRIDE), w - 8, (d) => wander(d) + 6, 0.78, 7);
    },
  ];

  /** In place of a section's line. */
  const alongLine = ({ box, index }: Part): Drawing => ({
    area: around(box, HALF),
    replaces: true,
    still: (g) => at(g, 0, box.h / 2, 0, 1, () => walkers[index % walkers.length](g, box.w)),
  });

  /** Down along a series' parts, from `top` to `foot`. */
  const downTo = (g: Pen, x: number, top: number, foot: number) => at(g, x, top, Math.PI / 2, 1, () => boots(g, 0, foot - top, () => 0, 1, 8));

  return { alongLine, downTo };
}
