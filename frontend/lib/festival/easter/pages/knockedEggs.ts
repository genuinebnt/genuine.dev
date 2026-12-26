import { branches } from "../../branches";
import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { skins } from "../../skins";
import { momentOf } from "../../small";
import { RIGHT } from "../../vista";
import { eggs } from "../eggs";
import { quietMeadow } from "./quietMeadow";

/** Where the two eggs meet. */
const [MEET_X, MEET_Y] = [47, -50];
const LONG = 37;
/** Seconds of a round. In the first two of a minute the challenger's egg cracks, and in the last one, at last, the red one. */
const ROUND = 20;
const DESIGNS = [1, 4, 5];
/** Within a round: they hit at 0; the winner is pleased, the loser gets another egg, for which the winner knocks on the table, and there are two feints before the next blow. */
const [PLEASED, LEAVES, BACK, KNOCKS, FEINTS] = [2.6, 5, 8.6, [6.5, 7.2, 7.9], [13.2, 15.8]] as const;
/** In the last round the challenger puts the egg that has won away and takes a fresh one. */
const [PUTS, TAKES] = [9.9, 11.7] as const;
const [TREE, LANTERN] = [-116, [-72, -80]] as const;
const TABLE = { y: -17, from: -84 };

/** Graph: two hands, two eggs, one knock. Whose egg stays whole has won, and the red one has not lost all day. */
export const knockedEggs: MakeOwnPage = (look) => {
  const { light } = look;
  const { burns, lit, paints, shine, ink, pick, dark, wood, leaf, grassland } = quietMeadow(look);
  const { egg } = eggs(look);
  const { limb } = branches(look);
  const { dark: child, fair: old } = skins(look);
  const { pale, near, hint, behind } = farAway(look, { day: [116, 138, 108], night: [150, 172, 148] });
  const [red, redDark, redLight] = [ink(0.96, 0.84, [206, 50, 52]), ink(0.96, 0.7, [166, 34, 42]), ink(0.96, 0.9, [238, 124, 116])];
  const [yellow, yellowDark, stripe] = [ink(0.92, 0.78, paints.y), ink(0.94, 0.66, paints.y.map((v) => v * 0.84)), ink(0.92, 0.78, paints.c)];
  const [wool, woolDark] = [ink(0.86, 0.68, [104, 132, 170]), ink(0.88, 0.56, [78, 104, 142])];

  const [linen, linenLight, linenDark] = [pick("#f1e4cc", "#b3a489"), pick("#faf3e4", "#cabda3"), pick("#dccbab", "#93836b")];

  /** Far off in the orchard the long table is laid. */
  const garden = (g: Pen) => {
    fill(g, pale, "M-330 1V-9Q-200 -15 -60 -11Q80 -7 230 -13V1Z");
    for (const [x, h, r] of [[178, 60, 26]]) {
      line(g, near, r * 0.17, `M${x} -8V${-h * 0.6}`);
      for (const [dx, dy, s] of [[-0.6, 0.2, 0.7], [0.6, 0.2, 0.7], [0, 0, 1], [-0.2, -0.44, 0.7]]) oval(g, pale, x + dx * r, -h + dy * r + r * 0.4, r * s, r * s * 0.86);
    }
  };
  /** The cloth on it, and the wind in the cloth. */
  const laid = (g: Pen, t: number) => {
    const [from, to, y] = [-262, -140, -20];
    line(g, near, 2, "M-252 -18V-5M-201 -18V-5M-150 -18V-5");
    const hangs = Array.from({ length: 24 }, (_, i) => {
      const x = to - ((to - from) * i) / 23;
      return `${x + 1.6 * Math.sin((t / 60) * TAU * 8 + i * 0.7)} ${y + 9 + 1.7 * Math.sin((t / 60) * TAU * 8 + i * 0.9)}`;
    });
    fill(g, near, `M${from} ${y}H${to}L${hangs.join("L")}Z`);
    fill(g, pale, `M${from - 1} ${y - 1.8}H${to + 1}V${y + 1}H${from - 1}Z`);
    for (const [x, colour] of [[-246, "p"], [-214, "y"], [-186, "b"], [-156, "p"]] as const) oval(g, hint(paints[colour], 0.5), x, y - 4.4, 2.4, 3.2);
  };
  /** The apple tree at the end of the table, and the branch that the lantern hangs on. */
  const tree = (g: Pen) => {
    const q = seeded(12);
    limb(g, [[TREE - 4, 1], [TREE, -28], [TREE - 3, -54], [TREE - 12, -74], [TREE - 10, -88]], 11, 2.4, wood, q);
    limb(g, [[TREE - 2, -46], [TREE + 12, -66], [LANTERN[0] - 16, -78], [LANTERN[0] + 2, -80.6], [LANTERN[0] + 20, -86]], 5.4, 1.2, wood, q);
    limb(g, [[TREE - 3, -58], [TREE + 4, -74], [TREE + 14, -87]], 3.6, 1, wood, q);
    limb(g, [[TREE - 5, -50], [TREE - 22, -62], [TREE - 38, -66]], 3.8, 1, wood, q);
    const [petal, heart] = [pick("#f6d3da", "#cfaab2"), pick("#e0909e", "#a8707c")];
    for (const [x, y] of [[TREE - 10, -88], [TREE - 14, -77], [TREE + 14, -87], [TREE + 6, -77], [TREE + 9, -64], [TREE + 24, -75], [LANTERN[0] - 12, -81], [LANTERN[0] + 10, -83], [LANTERN[0] + 21, -87], [TREE - 38, -66], [TREE - 24, -63]] as const) {
      for (const turn of [0.5, 2.5]) at(g, x, y, turn + q() * 0.7 - Math.PI / 2, 1, () => oval(g, leaf, 5, 0, 4, 1.9));
      if (q() < 0.7) for (let i = 0; i < 5; i++) oval(g, petal, x + 2 * Math.cos(i * 1.257), y - 1 + 2 * Math.sin(i * 1.257), 1.6);
      oval(g, heart, x, y - 1, 0.8);
    }
  };
  /** A lantern of iron and glass, with a candle in it. */
  const lantern = (g: Pen, swings: number) => {
    const [x, y] = LANTERN;
    const iron = ink(0.84, 0.56, [92, 92, 104]);
    shine(g, x, y + 21, 36, 1.2);
    at(g, x, y, 0.07 * swings, 1, () => {
      line(g, iron, 1, "M0 -1V3M-3.4 7Q-3.4 2.6 0 2.6T3.4 7");
      fill(g, lit("#e8f0f2", "#f3bf68"), "M-6.4 13H6.4L7.4 29H-7.4Z");
      if (burns) oval(g, "#ffe6ae", 0, 21, 4.6, 6);
      fill(g, pick("#fffaf0", "#fff6dc"), "M-1.9 22.4H1.9V29H-1.9Z");
      if (burns) fill(g, "#f08c2e", "M0 22C-2 21.6 -1.8 19.2 0 16.4C1.8 19.2 2 21.6 0 22Z");
      line(g, iron, 1.2, "M-6.4 13L-7.4 29M6.4 13L7.4 29M-7 21H7");
      fill(g, iron, "M-8.6 13.4L-3.4 7H3.4L8.6 13.4ZM-9 28.6H9V31.4H-9Z");
    });
  };
  /** The near edge of the table, with its cloth of linen. Whoever knocks sits behind it. */
  const table = (g: Pen) => {
    const { y, from } = TABLE;
    const ends = (colour: string) => {
      const along = g.createLinearGradient(RIGHT - 34, 0, RIGHT, 0);
      along.addColorStop(0, colour);
      along.addColorStop(1, `${colour}00`);
      return along;
    };
    // Its hem hangs free, in folds of which no two are alike.
    const FOLDS = [26, 34, 22, 40, 29, 24, 37, 30, 26, 42];
    const hem = (up: number) => FOLDS.map((wide) => `q${wide / 2} ${4.4 - up * 0.2} ${wide} 0`).join("");
    g.fillStyle = ends(pick("#c9b594", "#3b322b"));
    g.fill(new Path2D(`M${from + 1} -4H${RIGHT}V1H${from + 1}Z`));
    g.fillStyle = ends(linen);
    g.fill(new Path2D(`M${from} ${y}L${from - 2} -2.4${hem(0)}V${y}Z`));
    let x = from - 2;
    for (const [i, wide] of FOLDS.entries()) {
      x += wide;
      if (x < RIGHT - 34) line(g, linenDark, 1.4, `M${x} -2.8Q${x + 0.6} -8 ${x - 1.6 + (i % 3)} ${y + 5 + (i % 2) * 2.4}`);
    }
    g.lineWidth = 1.3;
    g.strokeStyle = ends(pick("#8fb0d0", "#7f93a6"));
    g.stroke(new Path2D(`M${from - 1.8} -4.8${hem(5)}`));
    g.fillStyle = ends(linenLight);
    g.fill(new Path2D(`M${from} ${y - 0.4}H${RIGHT}V${y + 3}H${from - 0.6}Z`));
  };

  type Own = { skin: string; blush: string };
  /** An arm that comes up from below, and a hand round an egg that points to the right and has its foot at 0, 0. */
  const palm = (g: Pen, { skin }: Own, [x, y]: readonly [number, number], cuff: string, cuffDark: string, isStriped: boolean) => {
    const long = Math.hypot(x, y);
    const [dx, dy] = [-y / long, x / long];
    const on = (share: number, aside = 0) => `${x * share - 3 + dx * aside} ${y * share + 7 + dy * aside}`;
    line(g, skin, 12, `M-3 7L${on(0.5)}`);
    line(g, cuff, 17, `M${on(0.42)}L${on(1.2)}`);
    if (isStriped) for (const share of [0.6, 0.78, 0.96]) line(g, stripe, 3, `M${on(share, 7)}L${on(share, -7)}`);
    line(g, cuffDark, 3.4, `M${on(0.38, 6.8)}L${on(0.38, -6.8)}`);
    oval(g, skin, 0, 3, 11.4, 12);
  };
  const fingers = (g: Pen, { skin, blush }: Own, isOld: boolean) => {
    line(g, skin, 6.4, "M-3 -7Q4 -14.6 15 -13");
    for (const [i, x] of [18, 12, 6, 0].entries()) {
      line(g, skin, 5.8, `M${x - 2} 14.4Q${x + 2.6} 9 ${x + 1.4 - i * 0.2} ${1.4 + i * 1.2}`);
      line(g, blush, 0.6, `M${x - 1} 9.6q2 .4 3 -.6`);
    }
    if (isOld) line(g, blush, 0.6, "M2 -10.4q1.6 -.4 2.6 -1.6M7 -12q1.4 -.2 2.2 -1.4");
    oval(g, pick("rgba(255,255,255,.5)", "rgba(255,240,230,.3)"), 14.4, -13.4, 2.2, 1.6, 0.1);
  };
  const redEgg = (g: Pen) => {
    const w = LONG * 0.37;
    fill(g, red, `M0 0C0 ${-w * 0.95} ${LONG * 0.3} ${-w * 1.12} ${LONG * 0.46} ${-w * 0.98}C${LONG * 0.78} ${-w * 0.84} ${LONG} ${-w * 0.42} ${LONG} 0C${LONG} ${w * 0.42} ${LONG * 0.78} ${w * 0.84} ${LONG * 0.46} ${w * 0.98}C${LONG * 0.3} ${w * 1.12} 0 ${w * 0.95} 0 0Z`);
    fill(g, redDark, `M0 0C0 ${w * 0.95} ${LONG * 0.3} ${w * 1.12} ${LONG * 0.46} ${w * 0.98}C${LONG * 0.78} ${w * 0.84} ${LONG} ${w * 0.42} ${LONG} 0Q${LONG * 0.8} ${w * 0.6} ${LONG * 0.4} ${w * 0.6}Q${LONG * 0.1} ${w * 0.5} 0 0Z`);
    line(g, redLight, 2.2, `M${LONG * 0.56} ${-w * 0.6}Q${LONG * 0.76} ${-w * 0.5} ${LONG * 0.86} ${-w * 0.2}`);
  };
  /** The tip of an egg is pushed in, the shell stands up round the hole, and cracks run away from there. */
  const cracks = (g: Pen, much: number, shell: string) => {
    if (much <= 0) return;
    g.globalAlpha = Math.min(1, much * 3);
    at(g, LONG, 0, 0, 1, () => {
      const rim = "M-3.6 -7.4L-1.8 -4.4L-4 -2.6L-1.6 -.4L-3.8 2L-1.4 4.2L-3.4 7";
      fill(g, pick("#f3e8d8", "#cfc4b6"), `${rim}L-8 4.6L-9.6 0L-8 -4.8Z`);
      fill(g, dark, "M-4.4 -4.8L-3.4 -2.6L-3.8 0L-3.2 2L-4.6 4.4L-7.4 2.6L-8 -.6L-7 -3.4Z");
      // Two splinters stay behind at the edge.
      fill(g, shell, "M-3.8 -7.4L-.8 -5.2L-3 -3.4ZM-3.6 6.8L.2 4.6L-2.6 2.8Z");
      line(g, dark, 0.9, "M-9 -2L-12.4 -4.4L-14.4 -2.8L-18 -6M-9 2.6L-12 2L-15 4.8M-7.6 -5.2L-10 -9");
    });
    g.globalAlpha = 1;
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => garden(g));
        grassland(g);
        tree(g);
      },
      moves: (g, seconds) => {
        behind(g, () => laid(g, seconds));
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        const now = (seconds + 0.12) % 60;
        const round = Math.floor(now / ROUND);
        const t = now % ROUND;
        const isRedOut = round === 2;
        /** The loser's hand goes away with the cracked egg, and comes back with the next one. */
        const goes = (from: number, back: number) => smooth((t - from) / 1.1) * (1 - smooth((t - back) / 1.1));
        const gone = goes(LEAVES, BACK);
        const isNext = t > (LEAVES + BACK + 1.1) / 2;
        const isFresh = isRedOut ? t > (PUTS + TAKES + 1.1) / 2 : isNext;
        const apart = 13 * smooth((t - 0.1) / 0.5) * (1 - smooth((t - 19.62) / 0.38)) - 9 * momentOf(t, FEINTS, 0.1, 0.16);
        const shakes = momentOf(t, [PLEASED], 1.7, 0.2);
        const circles = smooth((t - 11) / 1.6) * (1 - smooth((t - 18.6) / 0.8));
        lantern(g, often(13));
        const cracked = (isOut: boolean) => (isOut && !isNext ? smooth(t / 0.08) : 0);
        const [childDown, oldDown] = isRedOut ? [goes(PUTS, TAKES), gone] : [gone, 0];
        // Knock, knock, knock: next, please!
        const calls = 13 * momentOf(t, [KNOCKS[0] - 0.3], 2.2, 0.3) + 4.6 * momentOf(t, KNOCKS, 0.1, 0.16);
        const [childCalls, oldCalls] = isRedOut ? [calls, 0] : [0, calls];
        const [childShakes, oldShakes] = isRedOut ? [shakes, 0] : [0, shakes];
        // The challenger, small and dark, comes from the left.
        at(g, MEET_X - LONG - apart - 34 * childDown + 2.4 * circles * often(38), MEET_Y + 2 + 70 * childDown + childCalls - 5 * Math.abs(childShakes * often(150)) + 2.4 * circles * often(38, 1.6), -0.1 + 0.05 * often(9) - 0.2 * childShakes, 1, () => {
          palm(g, child, [-36, 42], yellow, yellowDark, true);
          at(g, 0, 0, Math.PI / 2, 1, () => egg(g, 0, 0, LONG, 0, DESIGNS[(round + (isFresh ? 1 : 0)) % 3]));
          cracks(g, cracked(!isRedOut), pick("#fbf3e4", "#d8ccba"));
          fingers(g, child, false);
        });
        at(g, MEET_X + LONG + apart + 34 * oldDown + 1.6 * circles * often(31, 2), MEET_Y - 1 + 70 * oldDown + oldCalls - 5 * Math.abs(oldShakes * often(150)) + 1.6 * circles * often(31), 0.07 + 0.04 * often(11) + 0.2 * oldShakes, 1, () => {
          g.scale(-1, 1);
          palm(g, old, [-36, 42], wool, woolDark, false);
          redEgg(g);
          cracks(g, cracked(isRedOut), red);
          fingers(g, old, true);
        });
        table(g);
        // Tock!
        const rings = smooth(t / 0.06) * (1 - smooth((t - 0.9) / 0.5));
        if (rings > 0.01) {
          g.globalAlpha = rings;
          const far = 13 + 6 * smooth(t / 0.4);
          const rays = [-2, -1.57, -1.14, 1.1, 1.57, 2.04].map((a) => `M${MEET_X + Math.cos(a) * far} ${MEET_Y + Math.sin(a) * far}L${MEET_X + Math.cos(a) * (far + 6)} ${MEET_Y + Math.sin(a) * (far + 6)}`);
          line(g, `rgb(${mix(light ? [226, 160, 70] : [255, 220, 150], [255, 200, 120], 0.3)})`, 1.7, rays.join(""));
          g.globalAlpha = 1;
        }
      },
    },
  };
};
