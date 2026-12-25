import { TAU, type Pen, type Rgb } from "../look";
import type { Mega } from "./inks";

/** How somebody stands: `lean` forward in parts of a turn, the arms from hanging down (0) to straight ahead (1) and up (2), a step from 0 to 1. */
export type Pose = { lean?: number; near?: number; far?: number; step?: number; sits?: boolean };
export type Clothes = { coat: Rgb; legs?: Rgb; hair?: Rgb; hat?: "cap" | "hood" | "helmet" | "straw" | "visor" | "bun"; stripe?: Rgb };

/** The people of the megacity, drawn from the side and looking to the right. They are the measure for everything else. */
export function megaPeople({ ink, c, light, pens, shine }: Mega) {
  const { form, draw, disc } = pens;
  const limb = (g: Pen, d: string, width: number, colour: string) => {
    draw(g, d, width + 1.1);
    draw(g, d, width, colour);
  };
  /** One of them, `s` high, with their feet at x, y. A negative `s` looks to the left. */
  const somebody = (g: Pen, x: number, y: number, s: number, { coat, legs = ink.line, hair = [60, 44, 40], hat, stripe }: Clothes, { lean = 0, near = 0.15, far = 0.1, step = 0.2, sits = false }: Pose = {}) => {
    const tone = (colour: Rgb, k = 0.9) => c(colour, k, k * 0.86);
    g.save();
    g.translate(x, y);
    g.scale(s / 30, Math.abs(s) / 30);
    const trousers = tone(legs, light ? 0.8 : 0.42);
    const shoe = c(ink.line, 0.95, 0.24);
    if (sits) {
      limb(g, "M-.6-9L5.6-8.6L5.8-1", 3, trousers);
      draw(g, "M5.2-.4L8.2-.4", 1.9, shoe);
      g.translate(0, 4);
    } else {
      const [a, b] = [step * 5, -step * 5];
      limb(g, `M0-13L${b * 0.4}-7L${b - 0.4}-1`, 2.8, trousers);
      limb(g, `M0-13L${a * 0.6 + 0.8}-7L${a}-1`, 3, trousers);
      for (const at of [a, b - 0.4]) draw(g, `M${at - 0.6}-.5L${at + 2.4}-.5`, 1.8, shoe);
    }
    g.translate(0, -12.6);
    g.rotate(lean * TAU);
    const arm = (reach: number, width: number, colour: string) => {
      const turn = reach * Math.PI * 0.5;
      const [ex, ey] = [Math.sin(turn * 0.7) * 4.6, -9 + Math.cos(turn * 0.7) * 4.6];
      const [hx, hy] = [ex + Math.sin(turn) * 4.4, ey + Math.cos(turn) * 4.4];
      limb(g, `M.2-9.4L${ex} ${ey}L${hx} ${hy}`, width, colour);
      disc(g, hx + Math.sin(turn) * 0.8, hy + Math.cos(turn) * 0.8, 1.1, tone(ink.skin), 0.3);
    };
    arm(far, 2.1, tone(coat, 0.72));
    form(g, "M-3.4.6C-3.8-4-3.6-9-1.8-11.4C-.6-12.2 1.4-12.2 2.4-11.2C3.6-8.6 3.6-4 3.2.6Z", tone(coat), 0.55);
    if (stripe) draw(g, "M-3.4-4.4L3.4-4.4", 1.3, light ? tone(stripe) : `rgb(${stripe})`);
    arm(near, 2.3, tone(coat));
    // The head, with a face that looks where they are going.
    form(g, "M-.6-11.6L1.6-11.4L1.6-13.4L-.6-13.6Z", tone(ink.skin, 0.8), 0.3);
    disc(g, 0.7, -15.4, 2.9, tone(ink.skin), 0.5, 3.1);
    form(g, "M-2.2-14.2C-3.2-17.4-1.4-19.2 1-19C3-19 4-17.8 3.9-16.6C2.4-17.2.8-16.8-.2-16C-.4-14.8-1-13.8-2.2-14.2Z", tone(hair, 0.95), 0.35);
    if (hat === "cap") form(g, "M-2.4-16.6C-2.4-19.6 3-20.4 3.8-16.9L6.4-16.4L6.2-15.8L-2.4-16.2Z", tone(stripe ?? ink.sign), 0.4);
    if (hat === "helmet") form(g, "M-3-16C-3.2-20.6 4.4-20.8 4.4-16.2L5.6-15.8L-3-15.6Z", tone(ink.sign), 0.45);
    if (hat === "straw") form(g, "M-6-15.6L.8-20.2L7.4-15.6C3-14.8-1.6-14.8-6-15.6Z", tone([226, 198, 132]), 0.45);
    if (hat === "bun") disc(g, -2.4, -19, 1.5, tone(hair, 0.95), 0.35);
    if (hat === "hood") form(g, "M-3-11.4C-4.6-16-3-20 .8-19.8C2.8-19.8 3.8-18.8 4-17.4C1.8-17.4.4-16-.2-11.2Z", tone(coat, 0.8), 0.45);
    if (hat === "visor") {
      draw(g, "M-2-15.8L4-15.8", 2, c(ink.line, 0.9, 0.3));
      draw(g, "M.6-15.8L4-15.8", 1.2, light ? tone(ink.cyan) : shine(ink.cyan, 1));
    }
    g.restore();
  };
  /** The one who is on a way through the whole city: on every page once, in the same yellow jacket, and never far from a red suitcase. `bag` is where that stands, in thirtieths of them. */
  const traveller = (g: Pen, x: number, y: number, s: number, pose: Pose = {}, bag: readonly [x: number, y: number] | null = [-9, 0]) => {
    if (bag) {
      const k = Math.abs(s) / 30;
      g.save();
      g.translate(x + (bag[0] * s) / 30, y + bag[1] * k);
      g.scale(k, k);
      draw(g, "M-1.6-9.6L-1.6-12.6L1.6-12.6L1.6-9.6", 0.9);
      form(g, "M-4-9.6L4-9.6L4 0L-4 0Z", c([196, 60, 44], 0.94, 0.86), 0.6);
      draw(g, "M-2-9.4L-2-.2M2-9.4L2-.2", 0.5, c(ink.line, 0.5, 0.3));
      disc(g, 0, -4.4, 1.3, c(ink.cyan, 0.9, 0.9), 0);
      g.restore();
    }
    somebody(g, x, y, s, { coat: ink.sign, legs: ink.steel, hat: "visor" }, pose);
  };
  return { somebody, traveller, limb };
}
export type People = ReturnType<typeof megaPeople>;
