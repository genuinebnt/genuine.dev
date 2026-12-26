import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { blinks, momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { faces } from "./faces";
import { quietMeadow } from "./quietMeadow";

const [CHILD, LAMP] = [34, 136];
/** Seconds of every twenty: caught; the rabbit goes behind the back; well, all right: would you like some?; and one more bite. */
const [HIDES, SHOWS, OFFERS, BITES] = [1.7, 8.2, 9.8, 16.6] as const;
/** Where a hand lies that has nothing to do. */
const KNEE = [19.6, -9.6] as const;
/** Either half of an arm. */
const HALF_ARM = 14;

/** One topic: the chocolate rabbit has lost its ears. Nobody knows anything about it. */
export const earsGone: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, shine, ink, wood, woodDark, dark } = quietMeadow(look);
  const { fair } = skins(look);
  const face = faces(look);
  const { pale, near, hint, dusk, behind } = farAway(look, { day: [146, 126, 122], night: [178, 166, 170] });
  const [chocolate, chocolateDark, chocolateLight] = [ink(0.94, 0.84, light ? [122, 74, 50] : [150, 96, 68]), ink(0.96, 0.8, light ? [84, 48, 34] : [104, 62, 44]), ink(0.9, 0.86, light ? [164, 110, 80] : [190, 134, 102])];
  const bitten = ink(0.96, 0.9, light ? [214, 166, 126] : [226, 178, 138]);
  const hair = ink(0.9, 0.74, [222, 152, 84]);
  const [jumper, jumperDark] = [ink(0.8, 0.7, paints.b), ink(0.88, 0.56, paints.b.map((v) => v * 0.82))];
  const trousers = ink(0.8, 0.6, light ? [104, 104, 128] : [122, 122, 150]);
  const [foilLight, foilDark] = [ink(0.94, 0.84, paints.p), ink(0.94, 0.7, paints.p.map((v) => v * 0.84))];
  const [ribbon, ribbonDark] = [ink(0.92, 0.8, [78, 150, 92]), ink(0.94, 0.68, [54, 116, 72])];
  const red = ink(0.94, 0.84, [214, 66, 66]);

  /** The living room: a sofa, and behind it the window to the garden. */
  const room = (g: Pen) => {
    dusk(g, "M-176 -44V-93H-106V-44Z", [-93, -44]);
    line(g, near, 3, "M-176 -44V-93H-106V-44");
    line(g, near, 1.8, "M-141 -93V-44M-176 -70H-106");
    fill(g, pale, "M-212 -4V-26Q-212 -32 -206 -32H-200V-40Q-200 -46 -192 -46H-90Q-82 -46 -82 -40V-32H-76Q-70 -32 -70 -26V-4Z");
    fill(g, near, "M-200 -14V-24Q-200 -27 -196 -27H-143V-14ZM-139 -14V-27H-86Q-82 -27 -82 -24V-14ZM-206 -4H-198V1H-206ZM-84 -4H-76V1H-84Z");
    fill(g, hint(paints.y, 0.3), "M-196 -26L-190 -42L-174 -37L-179 -24Z");
  };
  /** The window is open a little. */
  const curtain = (g: Pen, t: number) => {
    const blows = 0.5 + 0.5 * Math.sin((t / 60) * TAU * 7);
    fill(g, near, "M-184 -97H-98V-94H-184Z");
    fill(g, near, `M-182 -94H-162Q${-164 + 5 * blows} -72 ${-168 + 12 * blows} -46H${-182 + 3 * blows}Q-183 -70 -182 -94Z`);
    fill(g, near, `M-100 -94H-119Q${-117 + 4 * blows} -72 ${-114 + 8 * blows} -46H${-100 + 7 * blows}Q-99 -70 -100 -94Z`);
  };
  const floor = (g: Pen) => {
    const across = g.createLinearGradient(-300, 0, RIGHT, 0);
    for (const [share, much] of [[0, 0], [0.3, 1], [0.86, 1], [1, 0.3]] as const) across.addColorStop(share, `rgba(${wood.slice(4, -1)},${much * 0.6})`);
    fill(g, across, `M-300 1V-1.8H${RIGHT}V1Z`);
    fill(g, ink(0.4, 0.4, paints.l), "M-26 1Q-28 -4 -18 -4H92Q102 -4 100 1Z");
  };
  const standardLamp = (g: Pen) => {
    line(g, woodDark, 2.4, `M${LAMP} 0V-56`);
    fill(g, woodDark, `M${LAMP - 11} 1Q${LAMP - 10} -4 ${LAMP} -4T${LAMP + 11} 1Z`);
    const shade = `M${LAMP - 8} -70H${LAMP + 8}L${LAMP + 15} -48H${LAMP - 15}Z`;
    fill(g, lit("#f6dfb4", "#f7c980"), shade);
    if (burns) fill(g, "#ffe6b4", `M${LAMP - 4} -65H${LAMP + 4}L${LAMP + 9} -48H${LAMP - 9}Z`);
    line(g, ink(0.6, 0.6, [206, 150, 92]), 1.4, `M${LAMP - 8} -70H${LAMP + 8}M${LAMP - 15} -48H${LAMP + 15}`);
    line(g, ink(0.6, 0.6, [206, 150, 92]), 0.8, `M${LAMP + 8} -47V-39`);
  };
  /** Whoever peeled the foil off did it with care. That was at the beginning. */
  const foil = (g: Pen) => {
    fill(g, foilLight, "M-17 0L-15 -6L-10 -4L-7 -9L-2 -5L3 -8L5 -3L11 -4L9 0Z");
    fill(g, foilDark, "M-15 -6L-10 -4L-9 0L-17 0ZM-2 -5L3 -8L5 -3L1 0Z");
    line(g, ribbon, 1.6, "M10 -1Q15 -6 19 -2T27 -2");
  };

  /** A hare of chocolate as they stand in the shop, sitting and seen from the side, 0, 0 its middle. Nothing is wrong with it but the ears. */
  const rabbit = (g: Pen, whole: number) => {
    // Of the one ear there is a stump, of the other two thirds at least, with a bite out of its tip: there it is lighter, and one sees that it is hollow.
    at(g, -4, -17.4, -0.16, 1, () => {
      fill(g, chocolate, "M-3 3L-3.6 -1.6H3.4L3.2 3Z");
      oval(g, bitten, 0, -1.8, 3.6, 1.7, 0.08);
      oval(g, chocolateDark, 0.1, -1.7, 1.9, 0.8, 0.08);
    });
    at(g, 2, -16.6, 0.42, 1, () => {
      const top = -12.4 - 3 * whole;
      // Two teeth, side by side.
      const bite = `Q-1.2 ${top + 2.2} 1 ${top + 1.6}Q1.4 ${top + 5} 4.7 ${top + 4.6}`;
      fill(g, chocolate, `M-2.6 3C-4.4 -1 -5.6 ${top * 0.6} -4.4 ${top + 1}Q-3.6 ${top - 1.4} -1.7 ${top - 1.6}${bite}C5.4 ${top * 0.5} 4.4 -1 3 3Z`);
      fill(g, chocolateLight, `M-1 .6C-2.4 -2 -3.2 ${top * 0.6} -2.6 ${top + 3.6}Q-1.4 ${top + 5} .2 ${top + 4.8}Q1 ${top + 7} 2.7 ${top + 7}C3 ${top * 0.4} 2.4 -2 1.2 .6Z`);
      line(g, bitten, 1.5, `M-1.7 ${top - 1.2}${bite}`);
    });
    oval(g, chocolate, 14, 9.6, 4.6, 4.4);
    oval(g, chocolateLight, 14.6, 9, 3.3, 3.1);
    fill(g, chocolate, "M-7 15C-10 7 -10.6 -3 -5 -7C1 -11 11 -5 12.4 5C13.2 11 12 15 8 15Z");
    line(g, chocolate, 4.2, "M-6.6 -1Q-9 6 -8 13.4");
    line(g, chocolateDark, 0.9, "M-5.4 13Q-5.6 7 -4 3.4M9.4 13.4C12 6 4 1 -.6 6.4C-2.4 9 -1.6 12 0 13.4");
    fill(g, chocolate, "M-11.4 15.4Q-11.4 12 -7.6 12T-4.4 15.4ZM-3 15.4Q-2.6 12 3 12.2T9 15.4Z");
    line(g, chocolateLight, 1.5, "M4 -4.6Q8.8 -2 9.8 3");
    // Head, muzzle and cheek.
    oval(g, chocolate, -5.4, -12, 7.8, 6.7, 0.12);
    oval(g, chocolate, -10.6, -9.6, 3.8, 3.5);
    oval(g, chocolateLight, -7, -8.8, 3, 2.3);
    fill(g, bitten, "M-12.8 -7.4H-10.2L-10.5 -4.8H-12.5Z");
    line(g, chocolateDark, 0.5, "M-11.5 -7.4V-4.9");
    oval(g, chocolateDark, -14, -10.8, 1.2, 0.9);
    line(g, chocolateDark, 0.8, "M-13.6 -9.6Q-12.6 -7.2 -10 -8");
    oval(g, "#f8eee2", -8.4, -13.6, 1.9, 2.1);
    oval(g, dark, -8.8, -13.5, 1.1, 1.4);
    line(g, ribbon, 2.6, "M-8.6 -4.2Q-3 -2.4 1.6 -6.8");
    at(g, 0.4, -5.6, 0.1, 1, () => {
      fill(g, ribbon, "M0 0C1 -4.6 7 -5.4 7 -2.4C7 0 3 1 0 0ZM0 0C4 1 6.6 4 4.6 5.4C2.6 6.4 .4 3 0 0Z");
      oval(g, ribbonDark, 0.2, 0, 1.5);
    });
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => room(g));
        floor(g);
        shine(g, LAMP, -57, 40, 1.2);
        standardLamp(g);
        at(g, 92, -1, 0, 0.8, () => foil(g));
      },
      moves: (g, seconds) => {
        behind(g, () => curtain(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        /** From 0, in front of the tummy, round the side, to 1, behind the back. */
        const hidden = smooth((t - HIDES) / 1.5) * (1 - smooth((t - SHOWS) / 1.4));
        const offered = momentOf(t, [OFFERS], 5, 1.1);
        const bites = momentOf(t, [BITES], 1.3, 0.6);
        const isBehind = hidden > 0.5;
        const between = (from: number, to: number, share: number) => from + (to - from) * share;
        // At its side, where it goes from the front to the back, it is held up, clear of the knee, as far out as the arm goes.
        const side = isBehind ? 2 - 2 * hidden : 2 * hidden;
        // On its way across her front it leans over, so that its ear stays under her chin.
        const passes = 4 * offered * (1 - offered);
        const [hx, hy, big, lies] = [
          between(isBehind ? 0.6 : -2, 33, side) - 31 * offered - 6.4 * bites,
          between(isBehind ? -11.6 : -18.5, -29, side) + 2.5 * offered - 3 * passes + 2 * bites,
          1 - (isBehind ? 0.34 * (1 - side) : 0),
          between(isBehind ? 0.16 : 0.5, 0.1, side) - 0.5 * offered + 0.4 * passes - 0.36 * bites + 0.04 * often(9),
        ];
        // Who, me? Up there is a very interesting lamp.
        const innocent = momentOf(t, [HIDES + 1.3], 4.2, 0.5);
        const turn = 0.5 * innocent + 0.1 * offered * often(12);
        // Somebody whistles a little tune, and later somebody chews.
        /** The last bite takes a piece, and that is only back when nobody can see the hare. */
        const whole = t > HIDES + 2 ? 1 - smooth((t - BITES - 0.75) / 0.16) : 0;
        const says = innocent * (0.3 + 0.12 * often(110)) + Math.max(0, momentOf(t, [BITES + 2], 1.3, 0.2) * often(180)) * 0.3;
        at(g, CHILD, 0, 0, 1.24, () => {
          const [free, busy] = [Math.min(1, 1.6 * side + (isBehind ? 1 : 0)), 1 - offered];
          const left = [between(between(hx - 7.4 * big, hx + 3, offered), -KNEE[0], free), between(hy + 7 * big, KNEE[1], free)] as const;
          const right = [between(KNEE[0], hx + (9 - 4.4 * side) * big + 3 * bites, busy), between(KNEE[1], hy + 5 * big, busy)] as const;
          const joint = (from: number, hand: readonly [number, number]) => elbow([from, -28], hand, HALF_ARM, [from / 12, 0.5]);
          const sleeve = (from: number, hand: readonly [number, number]) => line(g, jumperDark, 6.4, `M${from} -28L${joint(from, hand).join(" ")}L${hand.join(" ")}`);
          /** Whoever holds something has the forearm and the hand on this side of it, and `more` of the upper arm. */
          const holds = (from: number, hand: readonly [number, number], more = 0) => {
            const [x, y] = joint(from, hand);
            line(g, jumperDark, 6.4, `M${x + (from - x) * more} ${y + (-28 - y) * more}L${x} ${y}L${hand.join(" ")}`);
            oval(g, fair.skin, ...hand, 3.6, 3.9);
          };

          /** The arm on this side takes the hare along, also behind the back. */
          const held = () => {
            sleeve(12, right);
            at(g, hx, hy, lies, big, () => rabbit(g, whole));
            holds(12, right, 0.8 * side ** 6);
          };
          const breath = 0.4 * often(17);
          if (isBehind) held();
          fill(g, jumper, "M-15 -2C-16 -16 -14 -31 -7 -34H7C14 -31 16 -16 15 -2Z");
          line(g, jumperDark, 1, "M-13 -8Q0 -5 13 -8M-14 -12.6Q0 -9.6 14 -12.6");
          // Cross-legged, with one sock that has a hole.
          line(g, trousers, 10, "M-10 -7Q-22 -6 -21 -3.6Q-10 -1 2 -4M10 -7Q22 -6 21 -3.6Q10 -1 -2 -4");
          oval(g, ink(0.9, 0.8, paints.y), -5, -3.6, 5.6, 3.8, 0.1);
          oval(g, ink(0.9, 0.8, paints.y), 6, -3, 5.6, 3.8, -0.1);
          oval(g, fair.skin, -9.4, -4.2, 1.5);
          line(g, fair.shade, 8, "M0 -33V-40");
          line(g, jumperDark, 2, "M-6.4 -33.4Q0 -31 6.4 -33.4");
          at(g, 0, -51.4 + breath - bites, 0.07 * innocent - 0.05 * bites + 0.03 * often(14), 1, () => {
            for (const side of [-1, 1]) {
              oval(g, hair, side * 17 - 3 * turn, -4, 5.6, 7, side * -0.3);
              oval(g, red, side * 13.6 - 3 * turn, -6.6, 2, 2.6);
            }
            face(g, { ...fair, hair }, 14.6, turn, { open: Math.min(blinks(t, 6.6), 1 - 0.9 * bites), says, smile: 0.7 + 0.3 * offered, brows: 0.8 * (1 - offered) }, (x, wide) => {
              // It must have come from somewhere.
              const round = (place: number) => x + wide * 0.9 * Math.sin(place + turn * 1.1);
              oval(g, chocolate, round(0.36), 9.4, 2.4, 1.7, -0.3);
              oval(g, chocolate, round(0.66), 5.4, 1.2, 1);
            });
          });
          sleeve(-12, left);
          if (!isBehind) held();
          holds(-12, left);
        });
      },
    },
  };
};
