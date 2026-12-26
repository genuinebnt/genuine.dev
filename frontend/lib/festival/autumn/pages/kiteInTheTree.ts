import { branches, type Pt } from "../../branches";
import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { PICTURE_LOOP } from "../../stage";
import { quietWood } from "./quietWood";

/** The tree, from its trunk to the last twig: a way through some points, thick at its foot and thin at its end. */
const BOUGHS: readonly (readonly [way: readonly Pt[], foot: number, end: number])[] = [
  [[[46, 0], [44, -20], [47, -42]], 9.6, 7],
  [[[46, -38], [28, -52], [8, -58], [-10, -70]], 5.4, 1.4],
  [[[47, -40], [66, -50], [84, -54], [102, -68]], 5.6, 1.4],
  [[[47, -42], [50, -60], [45, -76], [50, -92]], 4.2, 1.2],
  [[[14, -56], [4, -70], [7, -84]], 2.8, 0.9],
  [[[-2, -63], [-18, -62], [-30, -66]], 2.2, 0.8],
  [[[72, -52], [78, -68], [74, -84]], 2.8, 0.9],
  [[[92, -60], [106, -56], [118, -58]], 2.2, 0.8],
  [[[45, -26], [66, -32], [84, -34]], 2.8, 0.9],
  [[[47, -64], [36, -74], [34, -84]], 1.8, 0.7],
];
/** The few leaves it has kept. */
const KEPT: readonly Pt[] = [[-31, -64], [-11, -70], [8, -85], [33, -85], [51, -92], [119, -57], [85, -33]];
const [NEST_X, NEST_Y] = [53, -52];
/** Seconds of the minute at which the crow gets up, turns about and settles down again. */
const SETTLES = [1.6, 21.6, 41.6];
const FROM = SETTLES[0] + 1.2;
/** One after the other in a long line, and in a minute they are past. */
const BIRDS = 15;

/** Graph: the kite hangs in the tree, the ball that was to bring it down, and the stick that was to bring down the ball. Now a crow lives there. */
export const kiteInTheTree: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { ground, leavesLie, burns, maple, leafInk, pick, ink, pale, near, hint, behind } = quietWood(look);
  const { limb } = branches(look);
  const bark = tone(light ? 0.74 : 0.62, light ? [112, 88, 76] : [150, 126, 112]);
  const [red, yellow, blue, blueDark] = [ink(0.92, 0.8, [214, 74, 62]), ink(0.94, 0.84, [244, 192, 84]), ink(0.88, 0.76, [74, 138, 164]), ink(0.9, 0.7, [52, 108, 136])];
  const string = pick("#a08c7c", "#8f8078");
  const [wood, woodDark] = [ink(0.92, 0.8, [206, 150, 88]), ink(0.9, 0.66, [150, 98, 56])];
  const [feather, wing, gloss] = [pick("#4b4a5c", "#62627c"), pick("#3a394a", "#4e4e66"), pick("#6c6c84", "#8080a0")];
  const beak = pick("#8d8a9c", "#a5a3ba");

  /** Fields in stripes, a village with its church, and the hill behind it. */
  const fields = (g: Pen) => {
    fill(g, pale, "M-330 1V-13Q-250 -27 -170 -21Q-90 -14 -10 -20Q90 -30 230 -18V1Z");
    for (const [x, w, h, up] of [[-196, 15, 6, 6], [-178, 12, 8, 6], [-128, 17, 7, 7], [-108, 13, 6, 5], [-92, 11, 5, 5], [-214, 10, 5, 4]]) fill(g, near, `M${x} -17V${-17 - h}h-1.4L${x + w / 2} ${-17 - h - up}L${x + w + 1.4} ${-17 - h}h-1.4V-17Z`);
    fill(g, near, "M-158 -16V-38H-159.4L-153.6 -56L-147.8 -38H-149V-29.6L-144 -34.6L-136 -26.6V-16Z");
    if (burns) for (const [x, y] of [[-190, -21], [-172, -22], [-122, -21.6], [-103, -21], [-142, -24]]) fill(g, hint([255, 204, 126], 0.8), `M${x} ${y}h2.6v3h-2.6Z`);
    // The furrows all run towards the village.
    for (const [a, b, c, d] of [[-330, -296, -196, -190], [-262, -228, -180, -174], [-196, -160, -164, -158], [-128, -90, -148, -142], [-58, -18, -132, -126], [16, 60, -116, -110], [96, 142, -98, -92], [180, 230, -78, -72]]) fill(g, near, `M${a} 1L${c} -16H${d}L${b} 1Z`);
  };
  const birds = (g: Pen, t: number) => {
    g.lineCap = "round";
    for (let i = 0; i < BIRDS; i++) {
      // The first one flies at the tip, and one side of the line is longer than the other.
      const [side, back] = i % 3 ? [1, i - Math.floor(i / 3)] : [-1, i / 3];
      const x = 24 - ((t / PICTURE_LOOP + 0.42) % 1) * 450 + back * 8.6;
      const y = -80 + back * (side > 0 ? 2.2 : -2.4) + 1.2 * Math.sin((t / 60) * TAU * 7 + i * 0.5);
      const there = smooth((-24 - x) / 40);
      if (there <= 0 || x < -330) continue;
      const beat = 1.6 + 1.3 * Math.sin((t / 60) * TAU * 44 + i * 0.8);
      g.globalAlpha = there;
      line(g, hint(light ? [104, 92, 84] : [190, 180, 170], 0.5), 0.9, `M${x - 3.4} ${y - beat}Q${x - 1.2} ${y - beat * 0.6} ${x} ${y}Q${x + 1.2} ${y - beat * 0.6} ${x + 3.4} ${y - beat}`);
    }
    g.globalAlpha = 1;
  };
  const tree = (g: Pen) => {
    const q = seeded(5);
    fill(g, bark, "M36 1Q40.4 -4 40.6 -17H48.2Q49 -4 55 1Z");
    for (const [way, foot, end] of BOUGHS) limb(g, [...way], foot, end, bark, q);
    KEPT.forEach(([x, y], i) => maple(g, x, y + 2, 2.6 + q(), 8, leafInk(q), i % 2 ? 0.9 : 0.7));
  };
  const nest = (g: Pen) => {
    const q = seeded(8);
    fill(g, woodDark, "M-15 -4Q-13 6 0 6.4Q13 6 15 -4Q0 1 -15 -4Z");
    for (let i = 0; i < 26; i++) {
      const [x, turn] = [(q() - 0.5) * 24, (q() - 0.5) * 0.7];
      at(g, x, -1.6 + q() * 6 * (1 - Math.abs(x) / 17), turn - x * 0.02, 1, () => line(g, [wood, woodDark, bark][i % 3], 0.9, `M${-5 - q() * 3} 0H${5 + q() * 3}`));
    }
    // One bow of the kite's tail is part of the furniture by now.
    at(g, -9, -1.6, 0.4, 1, () => fill(g, yellow, "M0 0L-4.6 -2.8V2.8ZM0 0L4.6 -2.8V2.8Z"));
  };
  const kite = (g: Pen) => {
    fill(g, red, "M0 -17L11.4 -4L0 0ZM0 0L-11.4 -4L0 18Z");
    fill(g, yellow, "M0 -17L-11.4 -4L0 0ZM0 0L11.4 -4L0 18Z");
    line(g, woodDark, 0.8, "M0 -17V18M-11.4 -4L0 -2.6L11.4 -4");
  };
  /** Its tail, with a bow at every step: a wave runs down it. */
  const tail = (g: Pen, t: number) => {
    const on = (u: number) => [-3 * u + (2 + 8 * u) * Math.sin(u * 5 - (t / 60) * TAU * 21), 40 * u] as const;
    line(g, string, 0.8, Array.from({ length: 21 }, (_, i) => `${i ? "L" : "M"}${on(i / 20).join(" ")}`).join(""));
    [0.26, 0.5, 0.74, 0.98].forEach((u, i) => at(g, ...on(u), 0.5 * Math.cos(u * 5 - (t / 60) * TAU * 21), 1, () => fill(g, i % 2 ? yellow : red, "M0 0L-5 -3V3ZM0 0L5 -3V3Z")));
  };
  const ball = (g: Pen) => {
    oval(g, blue, 0, 0, 8.6);
    fill(g, pick("#fdf4e6", "#ddd4c6"), "M-8.5 -1.6Q0 2.8 8.5 -1.6Q8.7 .6 8 3Q0 7 -8 3Q-8.7 .6 -8.5 -1.6Z");
    line(g, blueDark, 0.6, "M-8.5 -1.6Q0 2.8 8.5 -1.6M-8 3Q0 7 8 3");
    oval(g, light ? "#a9cfdc" : "#8cb4c4", -3, -4.8, 1.8, 1.2, -0.5);
  };
  /** Grandfather's walking stick: it caught hold with its crook. */
  const stick = (g: Pen) => {
    line(g, wood, 2.6, "M0 38V2Q0 -4.6 -4.6 -4.6T-9 .4");
    line(g, woodDark, 2.8, "M0 36V38.4");
  };
  /** `up` is how far it has got up, `turns` which way it looks, from -1 to 1, and `ruffles` how much it shakes its feathers. */
  const crow = (g: Pen, up: number, turns: number, ruffles: number, open: number) => {
    const wide = 1 + 0.07 * ruffles;
    if (up > 0.05) line(g, wing, 1.2, `M-3 4V${1 - 5 * up}M4 4V${1 - 5 * up}`);
    at(g, 0, -5 * up, 0.05 * turns, 1, () => {
      g.scale(wide, 1);
      fill(g, wing, "M8 -5L21 -11.6L20 -6L23 -4.4L10 3Z");
      fill(g, feather, "M-11 1C-14 -9 -9 -16 -1 -16C8 -16 13 -9 12 1Q0 6 -11 1Z");
      fill(g, wing, "M-1 -11C6 -13 12 -8 13.4 1Q6 4 .4 .6Q-2.4 -5 -1 -11Z");
      line(g, gloss, 0.6, "M2.6 -7.6Q7.6 -7.6 10 -2M1.8 -4Q6 -4 8 .4");
    });
    at(g, -4 + 3 * turns, -19 - 5.4 * up, 0.06 * turns - 0.1 * up, 1, () => {
      fill(g, feather, "M-7 6C-9 -2 -7 -8.4 0 -8.6C7 -8.4 9 -2 7.6 6Q0 9 -7 6Z");
      const looks = 3.6 * turns;
      for (const x of [-3.4, 3.4]) oval(g, pick("#efe8de", "#e6e0da"), x + looks * 0.76, -3.2, 1.8, 1.9 * open + 0.01);
      eyes(g, [[-3.4 + looks * 0.9, -3.2], [3.4 + looks * 0.9, -3.2]], 1.15, open, "#17141f");
      const [tipX, tipY] = [looks + 10 * turns, 7.6 - 5 * Math.abs(turns)];
      fill(g, beak, `M${looks - 2.9} -1.4Q${looks} -3.4 ${looks + 2.9} -1.4Q${(looks + tipX) / 2 + 2.6} ${tipY * 0.4 - 0.6} ${tipX} ${tipY}Q${(looks + tipX) / 2 - 2.6} ${tipY * 0.8 + 0.6} ${looks - 2.9} -1.4Z`);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => at(g, 24, 0, 0, 1, () => fields(g)));
        ground(g);
        leavesLie(g, -60, 170, 22);
        tree(g);
      },
      moves: (g, seconds) => {
        const t = (seconds + FROM) % PICTURE_LOOP;
        behind(g, () => birds(g, t));
        const wave = (times: number, shift = 0) => Math.sin((t / 60) * TAU * times + shift);
        const wind = 0.6 * wave(11) + 0.4 * wave(17, 1);
        at(g, 88, -72, 0.44 + 0.05 * wind, 1, () => {
          at(g, 0, 18, -0.44 - 0.12 * wind, 1, () => tail(g, t));
          kite(g);
        });
        at(g, 17, -66, 0.05 * wave(9), 1, () => ball(g));
        at(g, -7, -66, 0.09 * wave(14, 2), 1, () => stick(g));
        const up = momentOf(t, SETTLES, 3.6, 0.6);
        const turns = up * wave(30, 1.2) + (1 - up) * (0.8 * momentOf(t, [9, 32, 50], 3, 0.4) - 0.8 * momentOf(t, [14, 27, 56], 3, 0.4));
        const ruffles = momentOf(t, SETTLES.map((at) => at + 3.8), 0.8, 0.2);
        at(g, NEST_X, NEST_Y, 0, 1, () => {
          at(g, 0.6 * ruffles * Math.sin(t * TAU * 5), -1, 0, 1, () => crow(g, up, turns, ruffles + 0.3 * wave(18), blinks(t, 8)));
          nest(g);
        });
      },
    },
  };
};
