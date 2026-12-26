import { glow, type Pen, type Rgb } from "../look";
import { mix } from "../paint";
import type { Mega } from "./inks";

/** Whoever walks through cyberspace: in their chair with a line in, as the figure of light they are in there, and the blocks everything there is made of. */
export function netrunner({ light, ink, c, box, shine, pens }: Mega) {
  const { form, draw, disc, plate, at, lamp } = pens;
  const TINTS: readonly [Rgb, Rgb, Rgb] = [ink.cyan, ink.violet, ink.sign];
  /** Light that is all there is of a thing. */
  const beam = (tint: Rgb, alpha: number) => shine(tint, light ? Math.min(1, alpha * 1.15) : alpha);

  /** The one who runs: in a chair that was a barber's once, with a line in from the neck. */
  const chair = (g: Pen, x: number, on: number, since: number, s = 1) => at(g, x, 0, s, () => {
    const beat = 0.7 + 0.3 * Math.sin(since * 4);
    // The rack that does the work.
    plate(g, 13, -36, 11, 36, 1.2, c(ink.line, 0.78, 0.16), 0.6);
    for (let i = 0; i < 6; i++) {
      box(g, 14.8, -33 + i * 5.4, 7.4, 3, shine([0, 0, 0], light ? 0.24 : 0.5));
      lamp(g, 16.4, -31.5 + i * 5.4, 0.7, [ink.cyan, ink.green, ink.sign][i % 3], (Math.floor(since * 8 + i * 3) % 3 ? 0.4 : 1) * (0.5 + on * 0.5), 4);
    }
    draw(g, "M15-14C11-9 12-17 6.6-19.6M17-6C10-2 11-12 6.4-17.6", 1.1, c(ink.red, 0.9, 0.8));
    // Chair, legs, body, arms and head, all leaning back.
    draw(g, "M-3 0L-3-7M-10-.4L4-.4", 2, c(ink.steel, 0.95, 0.6));
    form(g, "M-13-9.6L2-9.6L9-24.4L12-23L5.4-6.4L-13-6.4Z", c(ink.rust, 0.9, 0.66), 0.6);
    const trousers = c(ink.line, 0.82, 0.42);
    draw(g, "M1-11.4L-8.6-13.4L-13.6-4.6", 5);
    draw(g, "M1-11.4L-8.6-13.4L-13.6-4.6", 3.9, trousers);
    draw(g, "M-14.4-3L-18-4.6", 2.6, c(ink.cloth, 0.96, 0.8));
    form(g, "M-1.4-9.4C-1.6-13 3-22 6-24.4C8.6-25 10.4-23.6 10-21.4L4.4-9.6Z", c(ink.sign, 0.94, 0.84), 0.6);
    const reach = on * 4 + Math.sin(since * 6) * on * 1.2;
    draw(g, `M6-20L-1-${15.4 + reach * 0.6}L-7.6-${17 + reach}`, 3.6);
    draw(g, `M6-20L-1-${15.4 + reach * 0.6}L-7.6-${17 + reach}`, 2.5, c(ink.sign, 0.94, 0.78));
    disc(g, -8.6, -17.4 - reach, 1.5, c(ink.skin, 0.9, 0.8), 0.35);
    disc(g, 8.4, -28.6, 4, c(ink.skin, 0.9, 0.8), 0.5, 4.2);
    form(g, "M7-32.4C10-34.6 14.4-32 13.4-27.4C12.8-24.6 10-24.6 10-26C10.6-28.6 9.6-31 7-32.4Z", c([64, 40, 74], 0.95, 0.7), 0.4);
    form(g, "M3.8-30.4L10-30.8L10-27.4L4.4-27.2Z", light ? c(ink.cyan, 0.9) : shine(ink.cyan, 0.95), 0.45);
    if (!light) glow(g, 6, -28.6, 12, ink.cyan, 0.4 + on * 0.4);
    // What the hands are touching.
    if (on > 0.02) for (const [dx, dy, r] of [[-14, -26, 2.2], [-19, -20, 1.7], [-10, -31, 1.5]]) {
      draw(g, `M-8.6-${18.4 + reach}L${dx} ${dy}`, 0.45, beam(ink.cyan, on * 0.8));
      disc(g, dx, dy, r * beat * on, beam(ink.cyan, on), 0);
    }
  });
  /** The one in the chair as they are in there, seen from behind: the same hair and the same jacket, made of light. `step` is where their stride is, from -1 to 1. */
  const runner = (g: Pen, x: number, y: number, s: number, step: number) => at(g, x, y, s / 20, () => {
    const [coat, dark, hair] = [light ? ink.sign : mix(ink.sign, [255, 255, 255], 0.25), light ? mix(ink.cyan, [16, 40, 90], 0.6) : mix(ink.cyan, [4, 20, 40], 0.45), light ? ([64, 40, 74] as Rgb) : mix(ink.violet, [255, 255, 255], 0.2)].map((v) => `rgb(${v.map(Math.round)})`);
    const edge = light ? "rgba(16,40,84,.75)" : "rgb(206,250,255)";
    // The foot that leaves the ground shows its sole.
    for (const side of [-1, 1]) {
      const up = Math.max(0, side * step) * 2.2;
      form(g, `M${side * 0.2}-8.6L${side * 2.5}-8.6L${side * 2.2 + side * up * 0.1}-${4.4 + up * 0.5}L${side * 2}-${0.9 + up}L${side * 0.7}-${0.9 + up}L${side * 0.5}-${4.4 + up * 0.5}Z`, dark, 0);
      plate(g, side * 1.35 - 0.95, -1.3 - up, 1.9, 1.3 + up * 0.3, 0.5, edge, 0);
      const arm = side * step * 0.9;
      form(g, `M${side * 2.6}-15.6C${side * 4}-15.4 ${side * 4.3}-13 ${side * 4.4}-${11 + arm}L${side * 4}-${7.8 + arm}L${side * 2.9}-${7.8 + arm}L${side * 2.8}-12Z`, coat, 0);
      disc(g, side * 3.5, -7.2 - arm, 0.7, edge, 0);
    }
    form(g, "M-1.2-16.4L1.2-16.4C2.6-16.2 3.4-15.6 3.4-14.6L3.5-7.6C1.4-7 -1.4-7 -3.5-7.6L-3.4-14.6C-3.4-15.6-2.6-16.2-1.2-16.4Z", coat, 0);
    draw(g, "M-3.4-8.6C-1.2-8-.4-8 .4-8C1.4-8 2.4-8.2 3.4-8.6M0-15L0-8.2", 0.35, edge);
    box(g, -2.1, -13.6, 4.2, 1.5, dark);
    form(g, "M-2-16.2L2-16.2L1.5-15L-1.5-15Z", edge, 0);
    form(g, "M-2.3-16.4C-3.1-18.4-2.6-21.4 0-21.4C2.6-21.4 3.1-18.4 2.3-16.4C1-15.9-1-15.9-2.3-16.4Z", hair, 0);
    // What they are made of comes off behind them, grain by grain.
    for (const [i, [px, py]] of [[4.6, -17], [5.8, -13.4], [6.4, -18.6], [7.8, -15.2], [5.2, -9.8], [8.8, -12]].entries()) box(g, px + step * 0.4, py, 0.9 - i * 0.08, 0.9 - i * 0.08, beam(i % 2 ? ink.sign : ink.cyan, 0.9 - i * 0.1));
  });
  const cube = (g: Pen, x: number, y: number, s: number, tint: Rgb, turn: number) => at(g, x, y, s, () => {
    const [a, b] = [Math.cos(turn), Math.sin(turn)];
    const p = ([u, v, w]: readonly number[]) => [(u * a - w * b) * 6, v * 6 + (u * b + w * a) * 2.4] as const;
    const corner = (i: number) => p([i & 1 ? 1 : -1, i & 2 ? 1 : -1, i & 4 ? 1 : -1]);
    if (!light) glow(g, 0, 0, 14, tint, 0.5);
    disc(g, 0, 0, 2.4, light ? `rgb(${tint})` : "#fff", 0);
    for (const [i, j] of [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]]) draw(g, `M${corner(i).map((v) => v.toFixed(1)).join(" ")}L${corner(j).map((v) => v.toFixed(1)).join(" ")}`, 0.85, beam(tint, 0.95));
  });
  return { TINTS, beam, chair, runner, cube };
}
