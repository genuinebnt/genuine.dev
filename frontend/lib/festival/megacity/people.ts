import { folk, type Pose } from "../folk";
import type { Pen } from "../look";
import type { Mega } from "./inks";

/** The people of the megacity. */
export function megaPeople(mega: Mega) {
  const { ink, c, pens } = mega;
  const { form, draw, disc } = pens;
  const { somebody: anybody, limb } = folk(mega, { line: ink.line, skin: ink.skin, glass: ink.cyan });
  /** What somebody has on their head goes with the stripe on their coat. */
  const somebody: typeof anybody = (g, x, y, s, clothes, pose) => anybody(g, x, y, s, { hatInk: clothes.stripe ?? ink.sign, ...clothes }, pose);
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
