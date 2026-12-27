import type { Pen, Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place, Skin } from "../../people";
import { eyes } from "../../small";
import { jointOf, reachOf } from "../../joints";
import type { Seabed } from "./seabed";

/** How a diver looks: to which side and how far down the mask is turned, how far the eyes are open, how full the cheeks are, and how round the mouth. */
export type DiverMood = { turn?: number; down?: number; open?: number; cheeks?: number; says?: number; smile?: number; brows?: number; gaze?: number };
/** Half an arm, half a leg, and how long a flipper is. */
const [ARM, LEG, FLIPPER] = [11.5, 12.5, 17];

/** What a diver wears, and what of it is in the shade. */
export type Suit = readonly [own: Rgb, dark: Rgb];
const BLUE: Suit = [[84, 122, 158], [62, 94, 130]];

/** Whoever goes for a walk down here: a hood, a mask with one large glass, a bottle on the back, and flippers. Standing they are 62 high. */
export function diverOf({ wash, light, tone, rim, soft, dark, outlined, ball, tube, within, brass, water, burns, mouthInk }: Seabed, skin: Skin, stripe: string, wears: Suit = BLUE) {
  const [suit, suitDark, metal] = [wash(wears[0], 0.92, 0.78), wash(wears[1], 0.94, 0.62), wash(brass, 0.86, 0.74)];

  /** A leg from the hip to the heel, and the flipper: `toes` is where that points, 0 to the right. */
  const leg = (g: Pen, hip: Place, to: Place, toes: number, side: 1 | -1 = -1, isFar = false) => {
    const heel = reachOf(hip, to, LEG * 2);
    const knee = jointOf(hip, heel, LEG, LEG, side);
    tube(g, isFar ? suitDark : suit, 6.6, `M${hip}L${knee}L${heel}`);
    at(g, heel[0], heel[1], toes, 1, () => {
      outlined(g, stripe, `M-4.4 1.4C-5 -2.6 -1.6 -4.2 2 -3.4L${FLIPPER} -.8Q${FLIPPER + 1.6} .6 ${FLIPPER} 2H-3Q-4.2 2 -4.4 1.4Z`);
      line(g, rim, 0.6, `M4 -1.4L${FLIPPER - 1.4} .4M3.4 .2L${FLIPPER - 3} 1`);
    });
  };
  /** The trunk, from the hips at 0, 0 to the shoulders 24 further up, and the bottle on its back, which is at the left. `aside` is 1 from the side and 0 from the front, where the bottle is hidden. */
  const trunk = (g: Pen, aside = 1) => {
    at(g, 12.4 * (1 - aside), 0, 0, 1, () => {
      outlined(g, metal, "M-16 -21Q-16 -25.4 -12.4 -25.4Q-8.8 -25.4 -8.8 -21V-4H-16Z");
      line(g, rim, 1.6, "M-12.4 -25.4V-28.4");
      line(g, soft, 0.7, "M-15.4 -17H-9.4M-15.4 -9H-9.4");
    });
    const shape = "M-7 1.6C-9 -6 -9.4 -16 -7.6 -23Q0 -27 7.6 -23C9.4 -16 9 -6 7 1.6Q0 3.6 -7 1.6Z";
    outlined(g, suit, shape);
    within(g, shape, () => {
      at(g, -5 * (1 - aside), 0, 0, 1, () => fill(g, suitDark, "M-10 -26H-4.4C-6.6 -16 -6 -6 -3.6 4H-10Z"));
      line(g, stripe, 2.2, `M${3.4 * aside} -26C${5 * aside} -16 ${4.8 * aside} -6 ${3 * aside} 4`);
      line(g, rim, 2, "M-10 -2.4Q0 -.6 10 -2.4");
    });
  };
  /** An arm from its shoulder to its hand, which gets as far as the arm does; `side` is where the elbow goes. */
  const arm = (g: Pen, shoulder: Place, to: Place, side: 1 | -1, isFar = false) => {
    const hand = reachOf(shoulder, to, ARM * 2);
    const elbow = jointOf(shoulder, hand, ARM, ARM, side);
    tube(g, isFar ? suitDark : suit, 5, `M${shoulder}L${elbow}L${hand}`);
    const turn = Math.atan2(hand[1] - elbow[1], hand[0] - elbow[0]);
    at(g, hand[0], hand[1], turn, 1, () => {
      line(g, stripe, 1.8, "M-1.8 -2.2V2.2");
      ball(g, skin.skin, 1.8, 0, 2.9, 2.5, 0, 0.7);
      line(g, rim, 0.6, "M2.4 -2.2Q4.2 -3.8 5 -2");
    });
  };
  /** The head round 0, 0, 21 high: hood, face, mask, and on the forehead a small lamp for whoever needs one. It gives back where the mouth is. */
  const head = (g: Pen, { turn = 0, down = 0, open = 1, cheeks = 0, says = 0, smile = 1, brows = 0, gaze = 0 }: DiverMood, hasLamp = false): Place => {
    ball(g, suit, 0, 0, 10.6, 10.9);
    fill(g, suitDark, "M-10 -3C-9.4 -9 -4 -10.4 0 -10.4C-5 -7 -6.6 -2 -5.6 6Q-9.4 3 -10 -3Z");
    const x = turn * 3;
    ball(g, skin.skin, x, 2 + down * 0.6, 7.6, 7.6, 0, 0.7);
    if (cheeks > 0.03) for (const side of [-1, 1]) oval(g, skin.skin, x + side * 5.4, 5.6 + down * 0.6, 2 + 2.4 * cheeks, 1.6 + 2 * cheeks);
    for (const side of [-1, 1]) oval(g, skin.blush, x + side * (4.8 + cheeks), 5.8 + down * 0.6, 1.7 + cheeks, 1.3 + cheeks * 0.8);
    // The mask: one glass over both eyes and the nose.
    const [mx, my] = [turn * 4, -2.2 + down * 1.4];
    within(g, "M-10.6 0A10.6 10.9 0 1 1 10.6 0A10.6 10.9 0 1 1 -10.6 0", () => line(g, dark, 1.8, `M-12 ${-0.6 - down}Q${mx} ${my - 1} 12 ${-0.6 - down}`));
    const glass = `M${mx - 7.6} ${my - 2.6}Q${mx - 7.6} ${my - 5} ${mx - 5} ${my - 5}H${mx + 5}Q${mx + 7.6} ${my - 5} ${mx + 7.6} ${my - 2.6}V${my + 1}Q${mx + 7.6} ${my + 3.6} ${mx + 4.6} ${my + 3.6}H${mx + 2.6}L${mx + 1.6} ${my + 5}H${mx - 1.6}L${mx - 2.6} ${my + 3.6}H${mx - 4.6}Q${mx - 7.6} ${my + 3.6} ${mx - 7.6} ${my + 1}Z`;
    line(g, rim, 3, glass);
    fill(g, light ? "#e6f5f8" : tone(0.5, water), glass);
    within(g, glass, () => {
      oval(g, skin.skin, mx, my + 5, 5.6, 6.8);
      oval(g, skin.shade, mx + turn, my + 3.4, 1.7, 1.4);
      eyes(g, [[mx - 3.1 + turn * 0.6 + gaze, my - 0.6], [mx + 3.1 + turn * 0.6 + gaze, my - 0.6]], 1.35, open, dark);
      line(g, dark, 0.8, `M${mx - 4.6 + turn * 0.6} ${my - 3 - brows}q1.4 -.8 2.8 0M${mx + 1.8 + turn * 0.6} ${my - 3 - brows}q1.4 -.8 2.8 0`);
      line(g, light ? "rgba(255,255,255,.95)" : "rgba(255,255,255,.5)", 1.1, `M${mx - 6} ${my + 0.4}L${mx - 4} ${my - 4}`);
    });
    line(g, metal, 1.3, glass);
    if (hasLamp) {
      outlined(g, metal, `M${mx - 2.8} -8.4V-12.4H${mx + 2.8}V-8.4Z`, 0.7);
      ball(g, burns ? "#ffe9bd" : wash(brass, 0.5, 0.4), mx + turn * 1.4, -10.4, 1.9, 1.9, 0, 0.6);
    }
    const [mouthX, mouthY] = [turn * 4.2, 6.6 + down];
    if (says > 0.05) oval(g, mouthInk, mouthX, mouthY, 0.9 + 0.5 * says, 0.7 + 0.9 * says);
    else line(g, mouthInk, 0.9, `M${mouthX - 2} ${mouthY}q2 ${1.6 * smile} 4 0`);
    return [mouthX, mouthY];
  };
  return { leg, trunk, arm, head, suit, suitDark, metal };
}
