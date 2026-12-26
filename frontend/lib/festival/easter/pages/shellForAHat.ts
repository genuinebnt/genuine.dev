import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { eggs } from "../eggs";
import { quietMeadow } from "./quietMeadow";

const HEN = 78;
type Laid = readonly [x: number, high: number, leans: number, design: number];
/** The eggs in the nest. Somebody lives in the first, and the hen asks the white one and the yellow one. */
const [HOME, WHITE, YELLOW]: readonly Laid[] = [[0, 30, -0.03, 5], [24, 25, 0.06, 0], [44, 24, 0.15, 4]];
/** The second of the minute at which the yellow one does answer. */
const ANSWERS = 51.2;
const POST = -64;

/** TIL: somebody has come out of a painted egg, and wears the upper half as a hat. The hen looks at the next one: and you? */
export const shellForAHat: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, grassland, daisies, shine, ink, pick, dark, wood, woodDark } = quietMeadow(look);
  const { egg } = eggs(look);
  const { pale, near, behind, hint } = farAway(look, { day: [128, 124, 104], night: [166, 166, 150] });
  const [red, redDark] = [ink(0.94, 0.82, [206, 62, 58]), ink(0.94, 0.7, [166, 44, 46])];
  const [plume, plumeDark, plumeLight] = [ink(0.9, 0.76, [186, 112, 70]), ink(0.92, 0.64, [142, 78, 52]), ink(0.88, 0.82, [220, 158, 108])];
  const [tail, beak] = [ink(0.9, 0.62, light ? [70, 82, 84] : [104, 124, 124]), pick("#eca04a", "#dc9a52")];
  const [down, downDark] = [pick("#f8d25c", "#ecc456"), pick("#ecb93e", "#cf9f3c")];
  const [straw, strawDark, strawLight] = [ink(0.86, 0.68, [218, 176, 104]), ink(0.88, 0.54, [174, 128, 66]), ink(0.86, 0.78, [240, 208, 144])];

  /** The hen house stands on stilts, because of the fox, and a small ladder leads up to it. */
  const farm = (g: Pen) => {
    fill(g, pale, "M-330 1V-7Q-220 -17 -90 -12T230 -10V1Z");
    at(g, 36, 0, 0, 1, () => {
      line(g, near, 3, "M-206 0V-24M-158 0V-24");
      fill(g, pale, "M-214 -22V-48H-150V-22Z");
      fill(g, near, "M-222 -46L-182 -68L-142 -46ZM-218 -24H-146V-20H-218Z");
      fill(g, near, "M-172 -24V-36Q-166 -42 -160 -36V-24Z");
      fill(g, burns ? hint([255, 198, 112], 0.4) : near, "M-202 -32V-41H-190V-32Z");
      line(g, near, 1.7, "M-162 -21L-128 0M-169 -21L-135 0M-161 -16L-154 -16M-153 -11L-146 -11M-145 -6L-138 -6");
    });
  };
  /** Three clouds go from right to left, and after a minute each is where the one before it was. */
  const clouds = (g: Pen, t: number) => {
    for (let i = -2; i < 3; i++) {
      const x = i * 190 + 120 - (t / 60) * 190;
      fill(g, pale, `M${x - 26} -74Q${x - 27} -80 ${x - 18} -80Q${x - 14} -89 ${x - 3} -86Q${x + 6} -92 ${x + 13} -83Q${x + 25} -84 ${x + 26} -74Z`);
    }
  };

  /** The straw behind the eggs, and what of it lies in front of them. */
  const nest = (g: Pen, isFront: boolean) => {
    fill(g, isFront ? straw : strawDark, isFront ? "M-22 -10Q2 -4.6 20 -5Q44 -5 61 -10.6Q59 1 47 1H-8Q-20 1 -22 -10Z" : "M-20 -9Q-18 -17 20 -17T59 -9Q47 -3 20 -3T-20 -9Z");
    const q = seeded(isFront ? 41 : 29);
    for (const [colour, count] of [[strawDark, 14], [strawLight, 14], [straw, 12]] as const) {
      let way = "";
      for (let i = 0; i < count; i++) {
        const [x, y, turn, long] = [-14 + q() * 66, isFront ? -8 + q() * 7 : -16 + q() * 6, (q() - 0.5) * (isFront ? 1.3 : 2), 7 + q() * 9];
        way += `M${x - Math.cos(turn) * long} ${Math.min(0.6, y - Math.sin(turn) * long * 0.5)}L${x + Math.cos(turn) * long} ${Math.min(0.6, y + Math.sin(turn) * long * 0.5)}`;
      }
      line(g, colour, 1.2, way);
    }
  };
  /** An egg with a crack all round. Its upper half is `lifts` up and lies `tips` to one side, and `inside` is who is in it. */
  const halves = (g: Pen, [, h, , design]: Laid, lifts: number, tips: number, inside?: (crack: number) => void) => {
    const crack = -h * 0.56;
    const zigzag = (halfWide: number) => Array.from({ length: 9 }, (_, i) => `${halfWide * (i / 4 - 1)} ${crack + (i % 2 ? h : -h) * 0.06}`).join("L");
    const part = (region: string) => {
      g.save();
      g.clip(new Path2D(region));
      egg(g, 0, 0, h, 0, design);
      g.restore();
    };
    inside?.(crack);
    part(`M${zigzag(16)}V9H-16Z`);
    line(g, dark, 0.6, `M${zigzag(h * 0.345)}`);
    at(g, 10, crack - lifts, tips, 1, () => at(g, -10, -crack, 0, 1, () => part(`M${zigzag(16)}V-60H-16Z`)));
  };
  /** Whoever lives in the first one. `out` is how far it looks out, `looks` where to. */
  const chick = (g: Pen, crack: number, out: number, looks: number, open: number, says: number, flaps: number) => {
    const up = crack - 9 * out;
    for (const side of [-1, 1]) at(g, side * 9, crack - 1, side * (0.7 - 1.2 * flaps), 1, () => oval(g, downDark, side * 4 * out, 0, 5, 2.6));
    oval(g, down, 0, up + 4, 10, 11);
    const x = 3.4 * looks;
    for (const side of [-1, 1]) oval(g, "rgba(236,130,90,.36)", x * 0.5 + side * 6.4 - (side === Math.sign(looks) ? x * 0.2 : 0), up + 3.8, 1.9 - 0.3 * Math.abs(looks), 1.4);
    eyes(g, [[x - 4, up], [x + 4, up]], 1.7, open, dark);
    fill(g, beak, `M${x * 1.2 - 2.6} ${up + 2.6}Q${x * 1.2} ${up + 0.4} ${x * 1.2 + 2.6} ${up + 2.6}L${x * 1.6} ${up + 4.8 + says}Z`);
    if (says > 0.1) fill(g, redDark, `M${x * 1.2 - 1.8} ${up + 3.2}L${x * 1.6} ${up + 4 + says * 0.6}L${x * 1.2 + 1.8} ${up + 3.2}Z`);
  };
  /** All one sees of the one in the yellow egg. */
  const oneEye = (g: Pen, crack: number, much: number, open: number) => {
    fill(g, dark, `M-7.4 ${crack + 1}L-6.4 ${crack - 5.8 * much}H6.4L7.4 ${crack + 1}Z`);
    if (much < 0.3) return;
    oval(g, "#fffaf0", 1.6, crack - 2.6 * much, 2.8, 2.8 * open * much);
    oval(g, dark, 2.8, crack - 2.7 * much, 1.5, 1.7 * open * much);
  };

  /** The hen, seen from the side and looking left. Its head is wherever it wants to know something: `x`, `y` from its feet. */
  const hen = (g: Pen, x: number, y: number, tilt: number, open: number, says: number) => {
    line(g, beak, 1.8, "M-3 -10V0M7 -10V0M-3 0H-8M-3 0L-7 -2.4M7 0H2M7 0L3 -2.4");
    line(g, tail, 6, "M19 -23Q23 -34 30 -38M21 -21Q28 -30 35 -31M22 -18Q28 -23 35 -23");
    // The neck goes from the body to where the head is.
    line(g, plume, 14, `M-7 -25Q${-13 + x * 0.3} ${y * 0.5 - 18} ${x + 3} ${y + 3}`);
    fill(g, plume, "M-21 -26C-20 -36 -8 -37 0 -33C10 -29 20 -30 27 -26C31 -14 20 -5 4 -5C-12 -5 -22 -14 -21 -26Z");
    fill(g, plumeDark, "M-6 -26C4 -30 16 -26 22 -22C18 -12 4 -10 -3 -16Z");
    line(g, plumeLight, 1, "M2 -22q5 4 10 .6M0 -17.6q5 3.4 10 .4M9 -25q5 3 9 1");
    for (const [fx, fy] of [[-14, -24], [-12, -16], [-6, -11], [-16, -19]]) line(g, plumeLight, 1, `M${fx - 1.6} ${fy}q1.6 2 3.2 0`);
    at(g, x, y, tilt, 1, () => {
      fill(g, red, "M-6 -6C-9 -11 -4 -13 -3 -9.6C-3 -14 3 -14 2.6 -9.6C5 -13 9 -10 6.6 -5Z");
      oval(g, plume, 0, 0, 8, 7.4);
      fill(g, beak, `M-7 -2L-14 1.4L-7 ${3 + says}Z`);
      if (says > 0.2) line(g, redDark, 1, "M-11.6 1.8L-7 1.6");
      oval(g, red, -5, 6.4, 2, 3.4, 0.1);
      oval(g, plumeLight, 2.4, 1.6, 2.6, 2);
      eyes(g, [[-2.4, -1.4]], 1.9, open, dark);
    });
  };
  /** The gatepost of the yard. The lantern from the stable hangs on it. */
  const post = (g: Pen) => {
    fill(g, wood, `M${POST - 13} 1V-47L${POST - 10} -51L${POST - 6} -47V1Z`);
    line(g, woodDark, 1, `M${POST - 10.6} -6V-24M${POST - 8.4} -20V-40`);
    line(g, ink(0.76, 0.6, [112, 120, 134]), 1.6, `M${POST - 7} -43H${POST - 1}Q${POST + 1.4} -43 ${POST + 1.4} -40.6`);
  };
  const lantern = (g: Pen, flickers: number) => {
    const metal = ink(0.76, 0.6, [112, 120, 134]);
    line(g, metal, 1, "M-7 -20C-9 -34 9 -34 7 -20");
    fill(g, metal, "M-7.6 0H7.6V-5H-7.6ZM-5 -21H5L3 -25.4H-3ZM-6.6 -19H6.6V-21.4H-6.6Z");
    line(g, metal, 1.3, "M-7 -4V-20M7 -4V-20");
    fill(g, lit("#e6eef0", "#f3c26c"), "M-4 -5C-7 -10 -5.6 -16 -4 -19H4C5.6 -16 7 -10 4 -5Z");
    if (burns) fill(g, "#fff0c4", `M0 -6C-3 -8 -2 -12 0 ${-16 - flickers}C2 -12 3 -8 0 -6Z`);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => farm(g));
        grassland(g);
        daisies(g, 150, 40, 4);
        daisies(g, -112, 30, 2);
        post(g);
        nest(g, false);
      },
      moves: (g, seconds) => {
        behind(g, () => clouds(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const t = seconds % 20;
        shine(g, POST, -22, 54);
        at(g, POST, -40, 0.05 * often(11), 1, () => at(g, 0, 29, 0, 1, () => lantern(g, often(23))));
        // The chick stays out all day, and only ducks when the big head swings past.
        const out = 1 - 0.75 * momentOf(t, [9.2], 1, 0.3);
        // A hen looks in jerks: here, there, and with the other eye.
        const goes = (when: number, back: number) => smooth((t - when) / 0.24) * (1 - smooth((t - back) / 0.24));
        /** And you? And you? */
        const [toWhite, toYellow] = [goes(4, 9.2), goes(9.2, 15.4)];
        const pecks = momentOf(t, [5.6, 7.6, 10.4, 12.6], 0.14, 0.1);
        const answers = seconds > 40 ? seconds : 0;
        const peeps = momentOf(answers, [ANSWERS + 1.4], 2.6, 0.5);
        const cracked = momentOf(answers, [ANSWERS], 5.4, 0.4);
        const startles = momentOf(answers, [ANSWERS + 1.5], 0.9, 0.12);
        const [hx, hy] = [-29 - 11 * toWhite + 9 * toYellow + 5 * startles, -49 + 10 * toWhite + 10.4 * toYellow + 3 * pecks - 9 * startles + 0.5 * often(26)];
        const tilt = -0.14 + 0.24 * goes(1.4, 2.8) - 0.42 * (toWhite + toYellow) + 0.2 * goes(16.4, 18.4) + 0.2 * startles;
        const [nods, rocks] = [momentOf(t, [6.6], 1.4, 0.3), momentOf(t, [11.2, 13.2], 0.5, 0.45) * (1 - cracked)];
        at(g, HOME[0], -4, HOME[2], 1, () => halves(g, HOME, 11.6 * out, (0.2 + 0.7 * nods + 0.1 * often(20)) * 0.24 * out, (crack) =>
          chick(g, crack, out, 0.9 - 1.1 * goes(5.4, 7.4), blinks(t, 2.6), 2.4 * momentOf(t, [0.4, 1, 3.4], 0.26, 0.1), momentOf(t, [0.3, 1.1], 0.3, 0.12))));
        at(g, WHITE[0], -3, WHITE[2], 1, () => egg(g, 0, 0, WHITE[1], 0, WHITE[3]));
        at(g, YELLOW[0], -3, YELLOW[2] + 0.075 * rocks * often(110), 1, () => {
          egg(g, 0, 0, YELLOW[1], 0, YELLOW[3]);
          if (cracked < 0.01) return;
          g.globalAlpha = cracked;
          halves(g, YELLOW, 5.6 * peeps, 0.1 * peeps, (crack) => oneEye(g, crack, peeps, blinks(answers, 13.2)));
          g.globalAlpha = 1;
        });
        nest(g, true);
        at(g, HEN, 0, 0, 1, () => hen(g, hx, hy, tilt, blinks(t, 8.4), 1.6 * momentOf(t, [2, 5.2, 7.2, 10, 12.2], 0.3, 0.1)));
      },
    },
  };
};
