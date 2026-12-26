import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { eggs } from "../eggs";
import { quietMeadow } from "./quietMeadow";

const TOWER = 80;
/** Its way within the minute, as x, y and how it leans: it hovers before the empty arch, looks in, hangs itself up and stays. Before the minute is over it lets itself down into the tower, and what comes from behind the roof is the next one. */
const WAY: readonly (readonly [second: number, Spot])[] = [
  [0, [14, -80, 0]], [1.2, [14, -80, 0]], [2.6, [54, -80, 0]], [3.4, [TOWER - 6, -66, -0.16]], [4.4, [TOWER - 6, -66, -0.16]], [5.4, [TOWER, -61.6, 0]], [52, [TOWER, -61.6, 0]], [55, [TOWER, -14, 0]],
  [55.01, [TOWER + 6, -60, 0]], [57, [TOWER - 28, -80, -0.1]], [60, [14, -80, 0]],
];
type Spot = readonly [x: number, y: number, lean: number];
const HANGS = 5.4;
/** Seconds at which it begins to ring, each time for as long as it takes to forget it. */
const RINGS = [5.8, 24, 41] as const;
const SWING = 1.7;
/** It has brought an egg along, for nobody comes home from Rome with empty hands. When it turns round to go in, the egg falls out. */
const [DROPS, FALLS_FROM, LIES, ROLLS] = [0.8, -58, 14, 47] as const;

/** Follow: on Easter Saturday the bells fly home from Rome. The belfry is still empty, and somebody has hung out a light. */
export const bellsComeHome: MakeOwnPage = (look) => {
  const { light } = look;
  const { paints, grassland, daisies, shine, jar, ink, pick, edge, dark, wood, woodDark } = quietMeadow(look);
  const { egg } = eggs(look);
  const { pale, near, hint, behind } = farAway(look, { day: [104, 138, 112], night: [140, 172, 164] });
  const [wall, wallDark] = [ink(0.5, 0.66, light ? [232, 214, 184] : [196, 186, 172]), ink(0.6, 0.52, light ? [206, 184, 154] : [176, 164, 156])];
  const [tiles, tilesDark] = [ink(0.84, 0.66, [204, 116, 88]), ink(0.9, 0.54, [174, 92, 70])];
  const inside = pick("#8b8194", "#1f2030");
  const [bronze, bronzeDark, bronzeLight] = [pick("#dba24c", "#d59c4e"), pick("#b67c31", "#a8743a"), pick("#f3cd86", "#f0c987")];
  const white = pick("#ffffff", "#e6e2e4");
  const ribbon = ink(0.96, 0.84, paints.p);

  const hills = (g: Pen) => {
    fill(g, pale, "M-330 1V-20Q-262 -44 -178 -30Q-110 -20 -40 -26Q40 -32 120 -24Q180 -30 230 -38V1Z");
    fill(g, near, "M-330 1V-8Q-260 -10 -190 -17Q-120 -23 -50 -12Q30 -3 110 -10Q170 -15 230 -13V1Z");
    // The road comes over both hills, and gets broader.
    // The page shows there, or the evening sky.
    g.save();
    g.globalCompositeOperation = "destination-out";
    fill(g, "#000", "M-176 -30Q-160 -25 -178 -21Q-196 -17.4 -160 -14Q-108 -9 -150 1H-120Q-86 -10 -150 -16.6Q-180 -19 -168 -21.6Q-150 -26 -172.6 -30Z");
    g.restore();
    for (const [x, y, h] of [[-190, -29, 13], [-164, -27, 15], [-196, -20, 18], [-146, -18, 21], [-128, -12, 26], [-96, -9, 30], [150, -13, 17], [172, -14, 21], [196, -14, 25]]) oval(g, near, x, y - h * 0.46, h * 0.13, h * 0.54);
  };
  /** Two of its sisters, on their way to other churches. */
  const sisters = (g: Pen, t: number) => {
    for (const [late, high, size] of [[0.26, -72, 1], [0.46, -84, 0.76]]) {
      const share = (t / 60 + late) % 1;
      const flaps = Math.sin((t / 60) * TAU * 70 + late * 9);
      g.globalAlpha = Math.min(1, share * 6, (1 - share) * 6);
      at(g, -310 + 290 * share, high + 3 * Math.sin((t / 60) * TAU * 6 + late * 20), 0.16, size, () => {
        fill(g, hint([200, 190, 200], light ? 0.5 : 0.6), `M-1 -5Q-6 ${-9 - 3 * flaps} -9 ${-6 - 3 * flaps}Q-6 -2 -1 -3ZM1 -5Q6 ${-9 - 3 * flaps} 9 ${-6 - 3 * flaps}Q6 -2 1 -3Z`);
        fill(g, hint([206, 150, 70], 0.55), "M-1.6 -7H1.6C2.8 -5 2.4 -3 4 0H-4C-2.4 -3 -2.8 -5 -1.6 -7Z");
      });
    }
    g.globalAlpha = 1;
  };
  const church = (g: Pen) => {
    fill(g, wall, "M-27 1V-73H27V1Z");
    fill(g, wallDark, "M18 1V-73H27V1Z");
    line(g, tilesDark, 1.5, "M0 -88V-97M-3 -93.6H3");
    fill(g, tiles, "M-32 -71Q-9 -76 0 -90Q9 -76 32 -71Z");
    line(g, tilesDark, 0.8, "M-20 -74Q0 -76.4 20 -74M-9.6 -79Q0 -80.4 9.6 -79");
    fill(g, inside, "M-17 -31V-50Q-17 -68 0 -68T17 -50V-31Z");
    line(g, wallDark, 2, "M-17 -31V-50Q-17 -68 0 -68T17 -50V-31");
    line(g, woodDark, 3, "M-15.6 -59H15.6");
    fill(g, wallDark, "M-21 -31.6H21V-28H-21Z");
    line(g, edge, 0.5, "M-27 1V-71");
    fill(g, woodDark, "M-7 1V-13Q-7 -20.4 0 -20.4T7 -13V1Z");
    line(g, wood, 0.7, "M0 -20V1");
    // The arm the light hangs on.
    line(g, woodDark, 1.6, "M-27 -51H-40M-27 -45L-34 -51");
  };
  /** It hangs from 0, 0 and is 26 high. `spread` opens its wings, `flaps` moves them, `glad` shuts its eyes, `clapper` goes from side to side. */
  const bell = (g: Pen, spread: number, flaps: number, glad: number, clapper: number, open: number, flutter: number) => {
    if (spread > 0.03) for (const side of [-1, 1]) at(g, side * 5.6, 10, 0, 1, () => {
      g.scale(side * (0.3 + 0.7 * spread), 1);
      g.rotate(-0.2 - 0.42 * flaps);
      const wing = "M0 -2C4 -10 12 -13.6 21 -12.6C20.6 -9.6 19.4 -8 17 -7.4C17.6 -5 16 -3.4 13.4 -3.2C13.6 -.8 11 .8 8.4 .4C6.6 2.4 2 3 0 2Z";
      fill(g, white, wing);
      line(g, edge, 0.6, `${wing}M6 -4.6Q11 -8.6 17 -7.4M5 -1.6Q9 -4.4 13.4 -3.2`);
    });
    oval(g, bronzeDark, clapper * 5, 25 - Math.abs(clapper) * 1.2, 2.8);
    line(g, bronzeDark, 1.8, "M-2.4 4.4C-3.4 -.4 3.4 -.4 2.4 4.4");
    fill(g, bronze, "M-5 4.6Q0 1.8 5 4.6C7.4 8 7 13.4 8.6 17.4C9.6 19.8 11.2 21 11.8 23.2Q0 26 -11.8 23.2C-11.2 21 -9.6 19.8 -8.6 17.4C-7 13.4 -7.4 8 -5 4.6Z");
    fill(g, bronzeDark, "M5 4.6C7.4 8 7 13.4 8.6 17.4C9.6 19.8 11.2 21 11.8 23.2Q9 24 6 24.4C6 20 4.6 12 2.6 3.6Z");
    line(g, bronzeDark, 1, "M-9 18.2Q0 20.8 9 18.2");
    line(g, bronzeLight, 1.4, "M-5 8C-5.6 11 -5.4 13.6 -6 16");
    if (glad > 0.5) line(g, dark, 1, "M-3.4 12.6q1.5 -1.7 3 0M2.4 12.6q1.4 -1.7 2.8 0");
    else eyes(g, [[-1.6, 12], [4, 12]], 1.35, open, dark);
    // The ribbon it got in Rome, tied where it does not hang into its eyes.
    line(g, ribbon, 1.7, `M-1 1Q-8 ${1 + flutter} -11.4 ${7 + 2 * flutter}M1 1Q8 ${1 - flutter} 11 ${6 - 2 * flutter}`);
    fill(g, ribbon, "M0 1C-2.6 -3.6 -7.8 -3 -7 .4C-6.4 3 -2.6 3 0 1C2.6 -3.6 7.8 -3 7 .4C6.4 3 2.6 3 0 1Z");
    oval(g, ribbon, 0, 1, 1.7);
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => hills(g));
        grassland(g);
        daisies(g, -30, 30, 3);
        at(g, TOWER, 0, 0, 1, () => church(g));
      },
      moves: (g, seconds) => {
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => sisters(g, seconds));
        const t = seconds;
        // By night everybody who comes home finds a light.
        shine(g, TOWER - 39, -36, 50);
        at(g, TOWER - 39, -50.6, 0.05 * often(13), 1, () => jar(g, often(23)));
        const next = Math.max(1, WAY.findIndex(([second]) => second > t));
        const [[since, from], [until, to]] = [WAY[next - 1], WAY[next]];
        const [x, y, lean] = mix(from as Rgb, to as Rgb, smooth((t - since) / (until - since)));
        const hangs = smooth((t - HANGS + 0.5) / 0.6) * (1 - smooth((t - 55) / 0.1));
        const ringing = RINGS.findLast((when) => t > when) ?? RINGS[0];
        const loud = smooth((t - ringing) / 1.2) * (1 - smooth((t - ringing - 5.6) / 4));
        const swings = Math.sin(((t - ringing) / SWING) * TAU) * loud;
        // The egg falls, hops once, and when the last ringing shakes the ground it rolls away behind the tower.
        const falls = t - DROPS;
        if (falls > 0 && t < 52) {
          const high = falls < 0.7 ? FALLS_FROM * (1 - (falls / 0.7) ** 2) : -9 * Math.max(0, 1 - ((falls - 1) / 0.3) ** 2);
          const rolled = 60 * smooth((t - ROLLS) / 3.6);
          at(g, LIES + rolled, high - 5, 1.35 * smooth(falls / 0.9) + rolled / 6, 1, () => egg(g, 0, 6, 12, 0, 3));
        }
        const flying = () => at(g, x, y + (1 - hangs) * 1.6 * often(38), 0.4 * swings + (1 - hangs) * 0.05 * often(19) + lean, 1, () => bell(g, 1 - hangs, often(110), loud > 0.4 ? 1 : 0, Math.sin(((t - ringing) / SWING) * TAU - 1) * loud * 1.3, blinks(t, 16), 0.6 * often(31) * (1 - 0.6 * hangs)));
        g.save();
        // Inside the tower one sees it only through the arch, and behind the tower not at all.
        if (t > 52 && t < 55) g.clip(new Path2D(`M${TOWER - 17} -31.6V-90H${TOWER + 17}V-31.6Z`));
        else if (t >= 55) g.clip(new Path2D(`M-330 1V-110H${TOWER - 0.1}L${TOWER - 32} -71H${TOWER - 27}V1Z`));
        flying();
        g.restore();
        // As far as one can see a sound.
        for (const [far, late] of [[0, 0], [7, 0.4]]) {
          const heard = loud * Math.max(0, Math.sin((((t - ringing) / SWING) * 2 - late) * TAU * 0.5) ** 2);
          if (heard < 0.02) continue;
          g.globalAlpha = heard;
          line(g, bronze, 1.5, `M${TOWER + 35 + far} ${-58 - far * 0.6}Q${TOWER + 41 + far * 1.3} -49 ${TOWER + 35 + far} ${-40 + far * 0.6}M${TOWER - 35 - far} ${-64 - far * 0.6}Q${TOWER - 40 - far * 1.3} -60 ${TOWER - 39 - far} -55`);
          g.globalAlpha = 1;
        }
      },
    },
  };
};
