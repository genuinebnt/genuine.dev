import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { waypoints } from "../../waypoints";
import { quietEve } from "./quietEve";

/** The table: where it begins and ends, and how high its top is. */
const [TABLE, TOP] = [[-108, 260], -12] as const;
const LAMP = -62;
/** Where the largest one stands, and where the crook is that pushes it away by its stick, twice, and after some thought fetches it back. */
const APPLE_AT = waypoints([[0.4, 70, 0], [1.6, 61, 0], [3, 61, 0], [4.2, 53, 0], [12.6, 53, 0], [14.6, 70, 0]]);
const CROOK_AT = waypoints([
  [0.4, 85, -74], [1.6, 76, -74], [3, 76, -74], [4.2, 68, -74], [5.4, 88, -80], [7.4, 82, -76], [9.4, 90, -82], [11.2, 57, -94],
  [12.2, 61.6, -80], [12.6, 61.6, -80], [14.6, 78.6, -80], [15.8, 78, -94], [17.2, 94, -84], [19.4, 85, -74],
]);
const FROM = 0.7;
/** The window: its left and right edge, its top and its sill. */
const [LEFT, RIGHT_EDGE, HEAD, SILL] = [-236, -118, -92, -34];

/** Series: all sweets of the evening, in the order in which they will be eaten. The largest comes last, so it had better stand a little further away. */
export const sweetsInARow: MakeOwnPage = (look) => {
  const { light } = look;
  const { floor, pick, ink, dark, burns, glass, shine } = quietEve(look);
  const { pale, near, hint, dusk, behind } = farAway(look, { day: [112, 100, 134], night: [152, 146, 188] });
  const [red, redDark, shiny] = [ink(0.94, 0.86, [204, 44, 50]), ink(0.94, 0.8, [150, 26, 42]), pick("#f3a09a", "#e0807c")];
  const [orange, orangeDark] = [ink(0.92, 0.84, [238, 150, 66]), ink(0.92, 0.74, [212, 112, 44])];
  const [violet, violetDark] = [ink(0.88, 0.8, [140, 108, 184]), ink(0.9, 0.72, [104, 76, 148])];
  const [cream, brown] = [pick("#fbf3e4", "#ded3c4"), ink(0.92, 0.8, [128, 78, 58])];
  const [stick, wood, woodDark] = [pick("#d9b48a", "#b8946e"), ink(0.78, 0.6, [150, 112, 92]), ink(0.86, 0.5, [112, 82, 72])];
  const [glove, gloveDark, sleeve] = [ink(0.86, 0.7, [98, 150, 90]), ink(0.92, 0.6, [66, 112, 70]), pick("#4a4060", "#544a74")];

  const sweets: readonly (readonly [x: number, draw: (g: Pen) => void])[] = [
    [193, (g) => oval(g, ink(0.94, 0.84, [240, 196, 74]), 0, -3.6, 4.4, 3.8)],
    [175, (g) => {
      // Candy corn, in its three colours.
      fill(g, orange, "M-6.4 -1.6Q-6.8 0 -5 0H5Q6.8 0 6.4 -1.6L1.6 -13Q0 -15 -1.6 -13Z");
      fill(g, ink(0.94, 0.84, [246, 204, 84]), "M-6.4 -1.6Q-6.8 0 -5 0H5Q6.8 0 6.4 -1.6L5 -4.6H-5Z");
      fill(g, cream, "M-3 -9.6L-1.6 -13Q0 -15 1.6 -13L3 -9.6Z");
    }],
    [154, (g) => {
      // A bear of orange jelly.
      for (const side of [-1, 1]) {
        oval(g, orange, side * 5, -22.6, 2.8);
        oval(g, orange, side * 4.8, -2.8, 4.2, 3);
        oval(g, orange, side * 7, -11, 2.8, 4, side * 0.5);
      }
      oval(g, orange, 0, -8.4, 7.4, 8);
      oval(g, orange, 0, -18, 6.8, 6.2);
      oval(g, hint([255, 226, 160], 0.7), -2.6, -20.6, 1.7, 1.2, -0.5);
      oval(g, orangeDark, 0, -8, 4.4, 4.6);
      oval(g, orangeDark, 0, -16.4, 2.4, 1.7);
      for (const x of [-2.8, 2.8]) oval(g, dark, x, -19, 0.8);
    }],
    [117, (g) => {
      // A muffin, and on its cream sits a bat of chocolate.
      fill(g, violet, "M-15 -15H15L11.4 0H-11.4Z");
      line(g, violetDark, 1, "M-9.4 -15L-7.4 0M-3.4 -15L-2.8 0M3.4 -15L2.8 0M9.4 -15L7.4 0");
      fill(g, orange, "M-17.4 -15.6Q-19 -22 -12 -22.6Q-12.6 -28.6 -6.6 -28.8Q-5.6 -34.6 1 -36.4Q6.4 -33 6 -29Q13 -28.8 12 -22.6Q19 -22 17.4 -15.6Z");
      line(g, orangeDark, 1, "M-11.6 -22.4Q0 -19 12 -22.6M-6.2 -28.8Q0 -26 6 -29");
      fill(g, brown, "M0 -33L-2.6 -38.4L-3 -36Q-9 -42 -15.4 -37.4Q-11.4 -36.6 -11 -33Q-7.6 -34.6 -5.8 -30.6Q-3 -32 0 -28Q3 -32 5.8 -30.6Q7.6 -34.6 11 -33Q11.4 -36.6 15.4 -37.4Q9 -42 3 -36L2.6 -38.4Z");
      oval(g, brown, 0, -33.4, 2.8, 4);
    }],
  ];
  /** An apple in red sugar, on its head, with its stick up. */
  const apple = (g: Pen) => {
    fill(g, cream, "M-22 0Q-25 -5 -18 -5H18Q25 -5 22 0Z");
    line(g, stick, 3.6, "M1 -42L4.4 -66");
    fill(g, red, "M0 -42C-9 -48.6 -24.6 -45 -24.6 -26C-24.6 -10 -13 -2 -6 -2.6Q0 -4 6 -2.6C13 -2 24.6 -10 24.6 -26C24.6 -45 9 -48.6 0 -42Z");
    fill(g, redDark, "M6 -2.6C13 -2 24.6 -10 24.6 -26C24.6 -35 21 -40.6 16 -43C21 -31 17 -11 0 -3.6Q3 -3.6 6 -2.6Z");
    oval(g, redDark, 0.6, -42, 5.4, 1.7);
    fill(g, shiny, "M-18.6 -26C-18.8 -34 -15 -39.4 -9 -40.4C-13.6 -36 -15 -32 -15.4 -26.4Q-17 -24.6 -18.6 -26Z");
    oval(g, shiny, -16.4, -20.6, 1.7, 2.2, 0.2);
  };
  /** Whoever wants to be good has to be out of reach: a stick with a crook, a glove of striped wool, and a sleeve that goes off to the right. The crook is at 0, 0. */
  const crook = (g: Pen) => {
    line(g, woodDark, 4.2, "M-3 9.6Q-8.4 9.4 -8.4 4Q-8 -2.4 0 -1.6Q40 3 74 3T130 11");
    line(g, wood, 1.4, "M-9 4Q-8.6 -3 0 -2.4Q40 2 74 2T130 10");
    g.translate(-22, 0);
    fill(g, sleeve, "M136 -1Q180 -4 260 2V46Q186 42 134 19Z");
    for (const [x, y] of [[137, 0], [135, 6], [134, 12], [133.4, 18]]) oval(g, violet, x, y, 4.6, 4.2);
    fill(g, glove, "M106 -1Q112 -4 122 -3L135 -1L132 17L120 16Q108 16 105 11Q103 4 106 -1Z");
    line(g, gloveDark, 1.7, "M121 -2.6Q119.4 6 120.6 15.4M127 -2Q125.4 6 126.4 16");
    // Four fingers go round the stick, and the thumb lies along it.
    for (const [x, y] of [[107, 9], [111.4, 10.4], [115.4, 11]]) line(g, gloveDark, 0.7, `M${x + 2} ${y - 8}Q${x + 3} ${y - 3} ${x + 1.4} ${y + 2.6}`);
    line(g, glove, 5.4, "M112 -1.4Q104 -3.4 98 .4");
  };

  const window = (g: Pen) => {
    const panes = `M${LEFT} ${SILL}V${HEAD}H${RIGHT_EDGE}V${SILL}Z`;
    fill(g, pale, panes);
    dusk(g, panes, [HEAD, SILL]);
    // The street: roofs, one high chimney, a lamp.
    fill(g, near, "M-236 -34V-56L-222 -66L-208 -56V-48H-196V-58L-184 -67L-172 -58V-52H-160V-60L-150 -68L-140 -60V-46H-118V-34ZM-216 -58V-70H-212V-58Z");
    line(g, near, 3.4, `M${LEFT} ${SILL}V${HEAD}H${RIGHT_EDGE}V${SILL}M${(LEFT + RIGHT_EDGE) / 2} ${HEAD}V${SILL}`);
    fill(g, near, `M${LEFT - 7} ${SILL}H${RIGHT_EDGE + 7}V${SILL + 5}H${LEFT - 7}Z`);
  };
  /** Children go from door to door with little lamps: three one way, and two the other way. */
  const lamps = (g: Pen, t: number) => {
    for (const [i, [late, way]] of [[0, 1], [0.05, 1], [0.12, 1], [0.5, -1], [0.56, -1]].entries()) {
      const share = (t / 60 + late) % 1;
      const x = way > 0 ? LEFT + 6 + share * (RIGHT_EDGE - LEFT - 12) : RIGHT_EDGE - 6 - share * (RIGHT_EDGE - LEFT - 12);
      if (Math.abs(x - (LEFT + RIGHT_EDGE) / 2) < 2.4) continue;
      g.globalAlpha = Math.min(1, share * 12, (1 - share) * 12);
      oval(g, hint(burns ? [255, 196, 96] : [226, 150, 70], burns ? 0.85 : 0.5), x, SILL - 5.4 + 0.7 * Math.sin((t / 60) * TAU * 60 + i * 2), 1.7, 1.9);
      g.globalAlpha = 1;
    }
  };
  /** A turnip with a light in it: that is what they were before anybody had pumpkins. */
  const turnip = (g: Pen, flickers: number) => {
    line(g, ink(0.8, 0.62, [110, 146, 92]), 2.4, "M-1 -21Q-4 -28 -9 -29M0 -21Q0 -29 1 -32M1 -21Q4 -27 8 -27.6");
    fill(g, cream, "M0 -22C-13 -22 -15.6 -14 -13 -7C-11 -2 -6 0 0 0C6 0 11 -2 13 -7C15.6 -14 13 -22 0 -22Z");
    fill(g, violet, "M0 -22C-13 -22 -15.4 -15.4 -13.8 -10Q-7 -13.6 0 -11.4Q7 -13.6 13.8 -10C15.4 -15.4 13 -22 0 -22Z");
    // A small face, cut out down to the light, and a little surprised to be here.
    const cut = glass("#7d5568", "#ffd98c");
    oval(g, cut, -5, -14, 2.4, 2.9, 0.2);
    oval(g, cut, 4.6, -14.4, 2.1, 2.5, -0.2);
    fill(g, cut, "M-7 -8.4Q0 -5.6 7 -8.8Q5.6 -2.4 0 -2.4T-7 -8.4Z");
    fill(g, cream, "M-2.4 -7.2L1 -7.1L.6 -4.6H-2Z");
    if (burns) oval(g, `rgba(255,236,180,${0.4 + 0.2 * flickers})`, 3.4, -5, 1.4);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => window(g));
        floor(g, [-300, 230], light ? [206, 192, 200] : [50, 44, 56]);
        fill(g, wood, `M${TABLE[0]} ${TOP}H${TABLE[1]}V${TOP + 5}H${TABLE[0]}Z`);
        line(g, woodDark, 4, `M${TABLE[0] + 14} ${TOP + 5}V1`);
        for (const [x, draw] of sweets) at(g, x, TOP, 0, 1, () => draw(g));
      },
      moves: (g, seconds) => {
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => lamps(g, seconds));
        const flickers = 0.6 * often(37) + 0.4 * often(83, 1);
        shine(g, LAMP, TOP - 12, 56, 1 + 0.07 * flickers);
        at(g, LAMP, TOP, 0, 1, () => turnip(g, flickers));
        const t = (seconds + FROM) % 20;
        const [x] = APPLE_AT(t);
        const [endX, endY] = CROOK_AT(t);
        at(g, x, TOP, 0, 1, () => apple(g));
        at(g, endX, endY + 0.6 * often(40), 0.02 * often(13), 1, () => crook(g));
      },
    },
  };
};
