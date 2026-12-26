import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow, jointOf } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, eyes, momentOf } from "../../small";
import { eggs } from "../eggs";
import { quietMeadow } from "./quietMeadow";

const CHILD = 14;
/** The trees of the orchard: where they stand, and how high they are. */
const TREES = [[-238, 54], [-148, 70], [146, 60]] as const;
/** The bough of the last tree from which a swing hangs, and how long its ropes are. */
const [BOUGH, ROPES] = [{ x: 159, y: -33 }, 25] as const;
/** The tuft of grass that must be the hiding place. */
const TUFT = 70;
/** Seconds of every twenty at which the child looks to the left and at which it bends down to the tuft. Else it looks to the right. */
const [LEFT, BENDS] = [[11.4], [4.6]] as const;
/** Once a minute it puts the basket down, pushes the hat back and thinks. */
const THINKS = 12.6;
/** Either half of an arm of the child, which is 59 high without its hat. */
const HALF_ARM = 10.8;
/** How high its hips are, either half of a leg down to the boot, and where the basket stands beside it and is held. */
const [HIPS, HALF_LEG, BASKET] = [-22, 7.5, [-17.2, -20.9]] as const;

/** Discover: it has looked everywhere. Behind the trees, under the ladder, in the grass. Not on its own hat. */
export const eggOnTheHat: MakeOwnPage = (look) => {
  const { paints, grassland, blades, daisies, shine, jar, cane, ink, dark, blush, wood, woodDark } = quietMeadow(look);
  const { egg } = eggs(look);
  const { pale, near, hint, behind } = farAway(look, { day: [168, 124, 134], night: [206, 176, 186] });
  const skin = ink(0.94, 0.82, [246, 208, 180]);
  const hair = ink(0.86, 0.6, [186, 104, 62]);
  const straw = ink(0.88, 0.7, [240, 210, 142]);
  const strawDark = ink(0.92, 0.56, [214, 176, 104]);
  const [coat, coatDark] = [ink(0.86, 0.64, [112, 164, 176]), ink(0.9, 0.52, [86, 136, 150])];
  const boots = ink(0.9, 0.62, [228, 122, 92]);
  const buttons = ink(0.92, 0.74, paints.y);

  /** An orchard in flower, with the ladder that has been leaning there since autumn. */
  const orchard = (g: Pen) => {
    fill(g, pale, "M-330 1V-6Q-220 -13 -100 -9T230 -8V1Z");
    for (const [i, [x, h]] of TREES.entries()) {
      line(g, near, h * 0.075, `M${x} -4Q${x + 2} ${-h * 0.3} ${x} ${-h * 0.5}M${x} ${-h * 0.36}L${x - h * 0.2} ${-h * 0.6}M${x + 1} ${-h * 0.34}L${x + h * 0.22} ${-h * 0.62}`);
      const q = seeded(i + 60);
      for (const [dx, dy, r] of [[-0.27, 0.62, 0.17], [0.27, 0.64, 0.17], [-0.12, 0.82, 0.18], [0.14, 0.83, 0.17], [0, 0.66, 0.2]]) oval(g, pale, x + dx * h, -dy * h, r * h, r * h * 0.9);
      for (let k = 0; k < 13; k++) {
        const a = q() * TAU;
        const far = Math.sqrt(q()) * 0.32;
        oval(g, hint([244, 172, 188], 0.36), x + Math.cos(a) * far * h, -h * 0.72 + Math.sin(a) * far * h * 0.7, 1.7, 1.5);
      }
    }
    line(g, near, 1.7, "M-122 0L-135 -52M-112 0L-128 -53M-120.6 -8H-113.4M-122.6 -16L-115.8 -16.4M-124.6 -24L-118.2 -24.4M-126.6 -32L-120.6 -32.4M-128.6 -40L-123 -40.4");
  };
  /** Somebody has just jumped off it. */
  const swing = (g: Pen, t: number) => at(g, BOUGH.x, BOUGH.y, 0.2 * Math.sin((t / 60) * TAU * 17), 1, () => line(g, near, 1.1, `M-4 0V${ROPES}M4 0V${ROPES}M-6 ${ROPES}H6`));

  const basket = (g: Pen) => {
    line(g, woodDark, 1.2, "M-9 -9C-8 -24.6 8 -24.6 9 -9");
    at(g, -6, -5, -0.3, 0.86, () => cane(g, 15, paints.p));
    at(g, 6.4, -5, 0.26, 0.86, () => cane(g, 13, paints.b));
    egg(g, -3.4, -4, 11, -0.2, 3);
    egg(g, 3.8, -4, 11, 0.24, 1);
    fill(g, wood, "M-10.4 -9H10.4L8 1H-8Z");
    line(g, woodDark, 0.9, "M-9.6 -5.6H9.6M-8.8 -2.2H8.8M-5 -9L-4 1M0 -9V1M5 -9L4 1");
  };
  /** From the hips to the boots, which stay where they are when the knees bend. */
  const legs = (g: Pen, [hipX, hipY]: Place) => {
    for (const x of [-4.4, 4.4]) {
      const [hip, ankle]: readonly [Place, Place] = [[hipX + x * 0.9, hipY + 1], [x, -6]];
      line(g, ink(0.74, 0.5, [120, 118, 140]), 5, `M${hip.join(" ")}L${jointOf(hip, ankle, HALF_LEG, HALF_LEG, -1).join(" ")}L${ankle.join(" ")}`);
      fill(g, boots, `M${x - 3.4} -8H${x + 3.4}V-3.4Q${x + 6} -2.6 ${x + 5.6} 1H${x - 3.4}Z`);
    }
  };
  /** From the hips up, which are at 0, 0. `right` is where it looks, from -1 to 1, and `nods` how far its head is turned against the back. */
  const child = (g: Pen, right: number, down: number, open: number, nods: number, wears: () => void) => {
    fill(g, coat, "M-10.6 1.6C-11.4 -8 -9.6 -17 -5 -19Q0 -20.6 5 -19C9.6 -17 11.4 -8 10.6 1.6Q0 4 -10.6 1.6Z");
    line(g, coatDark, 0.8, "M0 -19V2.6");
    for (const y of [-13, -7, -1]) oval(g, buttons, 2.4, y, 1.1);
    at(g, 0, -18, nods, 1, () => {
      g.translate(0, -9);
      // Two plaits, and the round face that they frame.
      for (const side of [-1, 1]) {
        for (const [x, y, r] of [[9.4, 4, 3.4], [10.6, 8.6, 3], [11, 12.8, 2.5]] as const) oval(g, hair, side * x - right * 1.4, y, r);
        // The other one is behind the arm.
        if (side < 0) oval(g, boots, side * 11 - right * 1.4, 15, 1.6);
      }
      oval(g, hair, -right * 0.8, -1, 10.8, 10.4);
      oval(g, skin, 0, 0.6, 9.8, 9.4);
      g.save();
      g.beginPath();
      g.ellipse(0, 0.6, 9.8, 9.4, 0, 0, TAU);
      g.clip();
      at(g, right * 3.4, down * 1.6, 0, 1, () => {
        fill(g, hair, "M-15 -4C-8 -3 -3 -5 0 -9C3 -5 8 -3 15 -4V-16H-15Z");
        eyes(g, [[-4, 0.6], [4, 0.6]], 1.7, open, dark);
        for (const x of [-6.6, 6.6]) oval(g, blush, x, 4.4, 2.2, 1.6);
        oval(g, ink(0.9, 0.7, [228, 172, 142]), 0, 3, 1.3, 1);
        // The tip of a tongue: this is hard work.
        line(g, dark, 0.8, "M-2 6Q0 7.2 2.2 5.8");
      });
      g.restore();
      g.translate(0, 27);
      wears();
    });
  };
  /** The hat, its brim at 0, and what lies in the dent on top of it. */
  const hat = (g: Pen, wobbles: number) => {
    at(g, 0.4 * wobbles, -10.6, 0.13 * wobbles, 1, () => egg(g, 0, 0, 19, 0, 8));
    fill(g, straw, "M-9.6 0C-9.6 -8 -7.6 -11.6 -4.6 -11.4Q0 -8.6 4.6 -11.4C7.6 -11.6 9.6 -8 9.6 0Z");
    fill(g, ink(0.9, 0.7, paints.p), "M-9.8 -4.4Q0 -2 9.8 -4.4V-.4Q0 2 -9.8 -.4Z");
    fill(g, straw, "M-17.4 1.6C-15 -2.6 -9 -1 0 -1C9 -1 15 -2.6 17.4 1.6C12 4.4 -12 4.4 -17.4 1.6Z");
    line(g, strawDark, 0.7, "M-17.4 1.6C-12 4.4 12 4.4 17.4 1.6M-6 -8.4Q-7 -6.6 -7.2 -5.4");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => orchard(g));
        grassland(g);
        daisies(g, 100, 24, 3);
        daisies(g, -28, 18, 2);
      },
      moves: (g, t) => {
        behind(g, () => swing(g, t));
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const bends = momentOf(since, BENDS, 4, 1.3);
        const thinks = momentOf(t, [THINKS], 5.4, 0.9);
        const right = (1 - 2 * momentOf(since, LEFT, 4.6, 0.8)) * (1 - 0.7 * thinks);
        const leans = 0.62 * bends + 0.02 * often(14);
        /** When it bends down, its knees bend too and its hips go back, and its head stays up to see something. */
        const hips: Place = [-4.4 * bends, HIPS + 4.6 * bends];
        const [cos, sin] = [Math.cos(leans), Math.sin(leans)];
        // The jar hangs from a hand that goes round the hip with the rest of the child.
        const [handX, handY] = [20.4 + 3 * bends, -12.4 - 7.4 * bends];
        shine(g, CHILD + hips[0] + handX * cos - handY * sin, hips[1] + handX * sin + handY * cos + 12.6, 54);
        blades(g, TUFT, 1, 26, 15, seeded(9), 1, 0.12 * often(9) + 0.5 * bends * often(31));
        at(g, CHILD, 0, 0, 1, () => {
          legs(g, hips);
          at(g, ...hips, leans, 1, () => {
            /** Up to the brim, a push, and then the fingers go on along the crown as far as the arm goes. That is not far enough. */
            const [upTo, along] = [smooth((t - THINKS) / 0.9) * (1 - smooth((t - THINKS - 5.4) / 0.9)), momentOf(t, [THINKS + 1.7], 2.9, 0.5)];
            const taps = along * Math.max(0, often(110));
            // Down there it lies on the handle of the basket, which stands on the ground. Between the two it goes out to the side, with its arm nearly stretched.
            const [offX, offY] = [BASKET[0] - hips[0], BASKET[1] - hips[1]];
            const handle: Place = [offX * cos + offY * sin, offY * cos - offX * sin];
            const [palmX, palmY] = [handle[0] + (-15 - handle[0]) * upTo - 12 * Math.sin(upTo * Math.PI) + 3 * along, handle[1] + (-33 - handle[1]) * upTo - 2.6 * along - 1.2 * taps];
            const pushed = momentOf(t, [THINKS + 1], 4.6, 0.4);
            const sleeve = (side: -1 | 1, hand: readonly [number, number], to: readonly [number, number]) => `M${side * 7} -16L${elbow([side * 7, -16], hand, HALF_ARM, to).join(" ")}L${hand.join(" ")}`;
            line(g, coatDark, 5, sleeve(-1, [palmX, palmY], [-1, 0.3]));
            child(g, right * (1 - 0.2 * bends), bends - 1.1 * thinks, blinks(t, 17.4), -0.36 * bends, () => {
              at(g, right * 0.6 - 0.6 * pushed, -33.4 - 1 * pushed, -0.04 * right - 0.1 * pushed, 1, () => hat(g, 0.5 * often(26) + 1.5 * bends * often(44) - 1.6 * bends + 0.6 * pushed));
            });
            // The arm with the light goes ahead.
            const light = [19.6 + 3 * bends, -13.4 - 7.4 * bends] as const;
            line(g, coat, 5, sleeve(1, light, [0.2, 1]));
            oval(g, skin, ...light, 2.6);

            at(g, handX, handY, -leans + 0.06 * often(19), 0.9, () => jar(g, often(23)));
            at(g, ...handle, -leans, 1, () => at(g, 0, -BASKET[1], 0, 1, () => basket(g)));
            oval(g, skin, palmX, palmY, 2.6);
            if (along > 0.02) line(g, skin, 1.3, `M${palmX} ${palmY - 1}L${palmX + 0.8} ${palmY - 1.6 - 2.4 * along}M${palmX + 1.2} ${palmY - 0.6}L${palmX + 2.6} ${palmY - 1 - 2.2 * along}M${palmX - 1.2} ${palmY - 0.8}L${palmX - 1.4} ${palmY - 1.6 - 2 * along}`);
          });
        });
      },
    },
  };
};
