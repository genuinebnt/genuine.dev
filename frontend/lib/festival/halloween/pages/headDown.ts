import { type Look, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, dayOrNight, fill, line } from "../../pen";
import { eyes } from "../../small";

/** What a bat does while it hangs: where it looks, each from -1 to 1 as we see it, how far its two eyes are open, how much it smiles, how far it yawns, and how far it spreads the wing on the right. */
export type Hanging = { looks?: readonly [x: number, y: number]; left?: number; right?: number; smile?: number; tilt?: number; yawns?: number; spreads?: number };

/** A bat that hangs head down, its wings folded round it like a coat. Its feet are at 0, 0 and its ears end 38 under them. */
export function headDown(look: Look) {
  const pick = dayOrNight(look);
  const [coat, coatDark, coatLight] = [pick("#5b5170", "#6a608a"), pick("#463d59", "#4d4568"), pick("#8d82a4", "#9a90b8")];
  const [ear, iris, dark] = [pick("#d99aa6", "#c58a9c"), pick("#f2c65c", "#f6d376"), "#17131f"];
  return (g: Pen, { looks: [x, y] = [0, 0], left = 1, right = 1, smile = 1, tilt = 0, yawns = 0, spreads = 0 }: Hanging = {}) => {
    line(g, coatDark, 1.6, "M-2.4 3V-1.4Q-2.4 -2.6 -3.8 -2M2.4 3V-1.4Q2.4 -2.6 3.8 -2");
    at(g, 0, 24, tilt, 1, () => {
      for (const side of [-1, 1]) {
        fill(g, coat, `M${side * 1.4} 5L${side * 8.2} 14.4Q${side * 10.4} 5 ${side * 6.8} -1Z`);
        fill(g, ear, `M${side * 3.6} 5.4L${side * 7.4} 11.4Q${side * 8.6} 5 ${side * 6.2} 1Z`);
      }
      oval(g, coat, 0, 0, 8, 7.4);
      // Everything in the face is the other way up, the smile as well.
      oval(g, coatLight, x * 1.6, -2.4 + y, 4.2, 3.2);
      oval(g, dark, x * 2.2, -1 + y, 1.5, 1);
      line(g, dark, 0.7, `M${x * 1.8 - 2} ${-3.2 + y}Q${x * 1.8} ${-3.2 - 1.6 * smile + y} ${x * 1.8 + 2} ${-3.2 + y}`);
      if (yawns > 0.05) oval(g, dark, x * 1.8, -3.6 - 0.6 * yawns + y, 1.8, 1.9 * yawns);
      for (const [side, open] of [[-1, left], [1, right]] as const) {
        const eye = side * 3.6 + x * 1.5;
        if (open < 0.2) line(g, iris, 0.9, `M${eye - 1.8} ${1.6 + y}q1.8 -1.8 3.6 0`);
        else eyes(g, [[eye, 1.6 + y]], 1.9, open, dark, iris);
      }
    });
    // What a wing leaves free: the fur of its stomach.
    if (spreads > 0) fill(g, coatLight, "M-4 2C-6 8 -6 15 -4 20H4.6C6.4 14 6 7 3.4 2Z");
    // The wings: one lies over the other, and each has its bones and its claw.
    line(g, coatLight, 1.2, "M-8.8 18.6Q-11.4 19.4 -10.8 22.4");
    fill(g, coatDark, "M-2.6 1.4C-9 5 -11 12 -9 20Q-6.4 17.6 -4.4 20.4Q-1.6 17.4 1 20.6L4 3Z");
    if (spreads > 0) return at(g, 2, 0, 0, 1, () => {
      g.scale(0.28 + 0.72 * spreads, 1);
      fill(g, coat, "M0 2Q5 5 9.6 -1Q14.6 3.4 20 -3.4Q23.4 .6 30 -2.4Q29.6 12 17 20Q9 16.4 0 20.6Z");
      line(g, coatLight, 0.7, "M17 20Q14 9 9.6 -1M17 20Q19.6 9 20 -3.4M17 20Q28 12 30 -2.4M17 20Q9 16.4 0 20.6");
      line(g, coatLight, 1.2, "M17 20Q18.6 21.4 17.4 24");
    });
    line(g, coatLight, 1.2, "M8.8 18.6Q11.4 19.4 10.8 22.4");
    fill(g, coat, "M2.6 1.4C9 5 11 12 9 20Q6.4 17.4 4 20.6Q.4 17.6 -3 21.4C-2.4 14 -2 7 -1 2Z");
    line(g, coatLight, 0.6, "M2.4 3Q4.6 10 4 20M2.6 3Q7.4 9 9 19.4M-1 3Q-1.4 12 -2.8 20.6");
  };
}
