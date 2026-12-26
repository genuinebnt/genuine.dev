import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

/** Where the paws are, and well to the side of the two, the buoy that has the one light. */
const HANDS = 14;
const BUOY = { x: 122, y: -9, size: 0.7 };
const WATER = -6;
/** The two of them: which way their feet are, how large each is, and its fur. */
const OTTERS: readonly { side: 1 | -1; size: number; fur: Rgb }[] = [
  { side: 1, size: 1.04, fur: [156, 96, 60] },
  { side: -1, size: 0.92, fur: [204, 142, 84] },
];
/** Seconds of every twenty: the paws slip out of each other, one of them feels about, and has it again. */
const [SLIPS, FEELS, HAS] = [7, 8.6, 13.4];
/** Where it feels about: over the water, on the other one's nose, there again, and then where the paw is, which it keeps. Each place with its second. */
const searchAt = waypoints([[FEELS, -4, -8], [9.5, 0, -5], [10.4, 8, -13], [11, 7, -16], [11.6, 8, -13], [12.6, 6, -8], [HAS, 5, -6.6]]);
/** How long each half of a foreleg is, and how much nearer it lets itself drift while it feels about: always so near that its foreleg is just long enough. */
const ARM = 11.7;
const nearsAt = waypoints([[FEELS, 0, 0], [9.5, 3.4, 0], [10.4, 13, 0], [11.6, 13, 0], [12.6, 9.8, 0], [HAS, 8.6, 0], [HAS + 1.6, 0, 0]]);

/** TIL: otters hold hands when they sleep, so that neither drifts away. */
export const pawInPaw: MakeOwnPage = (look) => {
  const { light } = look;
  const { ground, shine, lantern, ink, pick, dark, blush } = quietPark(look);
  const { pale, near, behind } = smallTown(look);
  const water = light ? "124,178,216" : "50,84,132";
  const cream = ink(0.94, 0.78, [246, 226, 198]);
  const red = ink(0.94, 0.7, [214, 64, 62]);

  /** Water with soft ends, from `y` down; `much` is how thick it is. */
  const sea = (g: Pen, y: number, much: number) => {
    const G = g.createLinearGradient(-150, 0, 210, 0);
    for (const [share, is] of [[0, 0], [0.24, 1], [0.78, 1], [1, 0]] as const) G.addColorStop(share, `rgba(${water},${is * much})`);
    g.fillStyle = G;
    g.fillRect(-150, y, 360, 1 - y);
  };
  /** On its back, 62 long, its feet at the left and its head at the right. Its paw is at `px`, `py`. */
  const otter = (g: Pen, colour: Rgb, breath: number, nose: number, turns: number, [px, py]: readonly number[]) => {
    const [fur, deep] = [ink(0.92, 0.7, colour), ink(0.94, 0.58, colour.map((v) => v * 0.78))];
    line(g, deep, 5, `M-58 -2Q-68 -1 -76 ${-4 - 1.5 * turns}`);
    for (const x of [-61, -54]) at(g, x, -9, -0.3, 1, () => fill(g, deep, "M-2.4 4C-5 -1 -4.6 -6 -3 -7.4Q0 -5.6 3 -7.4C4.6 -6 4 -1 2.4 4Z"));
    fill(g, fur, `M-14 0C-18 ${-12 - breath} -34 ${-15 - breath} -48 -11C-58 -9 -64 -4 -58 2Z`);
    fill(g, cream, `M-20 -5C-24 ${-11 - breath} -36 ${-12.6 - breath} -46 -9.4C-52 -7 -50 -3.6 -44 -3Z`);
    // One paw lies on its belly.
    line(g, deep, 4.4, `M-24 -4Q-27 ${-9 - breath} -34 ${-9.4 - breath}`);
    at(g, -19, -17.6, 0.2 + 0.08 * turns, 1, () => {
      for (const x of [-9, 9]) oval(g, deep, x, -7.4, 3);
      oval(g, fur, 0, 0, 12, 10.8);
      fill(g, cream, "M-8 3C-8 -1.6 -3.6 -2.4 0 -2.4C3.6 -2.4 8 -1.6 8 3C8 7.4 4 9.4 0 9.4C-4 9.4 -8 7.4 -8 3Z");
      at(g, 0, -0.7 * nose, 0.12 * nose, 1, () => fill(g, dark, "M-3 -.6C-3 -2.8 3 -2.8 3 -.6C3 1.2 1.2 2 0 2C-1.2 2 -3 1.2 -3 -.6Z"));
      line(g, dark, 0.8, `M0 2V3.8Q-2.4 6 -4.8 ${4.6 - nose}M0 3.8Q2.4 6 4.8 ${4.6 - nose}`);
      line(g, pick("rgba(110,80,70,.5)", "rgba(20,16,20,.5)"), 0.4, "M-5.4 2.4L-12.6 1.4M-5.4 3.8L-12 5M5.4 2.4L12.6 1.4M5.4 3.8L12 5");
      for (const x of [-8.4, 8.4]) oval(g, blush, x, 0.4, 2, 1.6);
      eyes(g, [[-5.6, -3.4], [5.6, -3.4]], 1.8, 0, dark);
    });
    // The other one lies on the water, below the chin, and one sees all of it.
    const [shoulder, wrist]: Place[] = [[-24, -4.6], [px - 1.6, py + 0.6]];
    const foreleg = `M${shoulder}L${elbow(shoulder, wrist, ARM, [0, 1])}L${wrist}`;
    line(g, deep, 6, foreleg);
    line(g, fur, 4.8, foreleg);
    oval(g, deep, px, py, 3.7, 3.2, -0.4);
  };
  /** A buoy, that lies in the water a little askew, and on it the one light. */
  const buoy = (g: Pen) => {
    fill(g, red, "M-11 0L-9 -12H9L11 0Z");
    fill(g, pick("#fdf3ea", "#cfc4c0"), "M-10.2 -5H10.2L9.6 -8.4H-9.6Z");
    line(g, ink(0.8, 0.56, light ? [92, 98, 114] : [140, 148, 170]), 1.5, "M-7 -12L-3 -40H3L7 -12M-5.8 -20H5.8M-3 -40Q0 -44 3 -40");
    at(g, 0, -40.6, 0, 1, () => lantern(g));
  };

  return {
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The coast: rocks, and a lighthouse that has long been dark.
          fill(g, pale, "M-330 1V-20L-300 -26L-276 -18L-250 -30L-214 -22L-188 -34L-150 -38L-128 -30L-108 -16L-86 -12L-70 1Z");
          fill(g, near, "M-206 1L-190 -14L-170 -10L-152 -20L-130 -12L-112 1Z");
          fill(g, pale, "M-164 -36L-160 -78H-146L-142 -36Z");
          fill(g, near, "M-163 -80H-143V-77H-163ZM-158 -80V-88H-148V-80ZM-160 -88L-153 -94L-146 -88ZM-162.4 -52L-161.4 -62H-144.6L-143.6 -52Z");
        });
        ground(g, light ? [150, 182, 208] : [66, 90, 128]);
        shine(g, BUOY.x, BUOY.y - 31 * BUOY.size, 72, 1.1);
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        // Far out there is a swell.
        behind(g, () => {
          for (const [tone, y, long, times] of [[pale, -11, 25, 5], [near, -8, 19, -7]] as const) fill(g, tone, `M-330 1L${Array.from({ length: 57 }, (_, i) => -330 + i * 10).map((x) => `${x} ${(y + 1.7 * Math.sin(x / long + (t / 60) * TAU * times)).toFixed(2)}`).join("L")}V1Z`);
        });
        sea(g, WATER - 1.6 + 0.5 * often(8), 0.45);
        at(g, BUOY.x, BUOY.y + 0.8 * often(10), 0.07 * often(7, 1), BUOY.size, () => buoy(g));
        const apart = smooth((since - SLIPS) / 1.6) * (1 - smooth((since - HAS) / 1.6));
        const nose = momentOf(since, [10.4], 1.2, 0.2);
        // The current turns the two of them: once the one is a little nearer, and once the other.
        const turns = often(1);
        const drifts = 5 * often(2, 1);
        const [nears] = nearsAt(since);
        const sleeper = [5.4 * apart, -8 + 1.6 * apart] as const;
        const feels = since < FEELS ? [-4 * apart, -8] : since < HAS ? searchAt(since) : [5 * apart, -8 + 1.4 * apart];
        for (const [i, { side, size, fur }] of [...OTTERS.entries()].reverse()) at(g, HANDS + drifts - side * 3.4 * apart + (i ? 0 : nears), WATER + 1.4 + side * 1.4 * turns + 0.7 * often(8, i), side * (0.03 * often(8, i * 2) + 0.014), size * (1 + side * 0.03 * turns), () => {
          g.scale(side, 1);
          const away = side * 3.4 * apart;
          const paw = i ? [-(sleeper[0] + away) / size, sleeper[1] / size] : [(feels[0] + away - nears) / size, feels[1] / size];
          otter(g, fur, 0.8 * often(12, 2 + i), i ? nose : 0, often(6, i), paw);
        });
        sea(g, WATER + 0.6 + 0.5 * often(8, 1), 0.86);
        for (const [i, x] of [-62, -16, 46, 118].entries()) {
          const wide = 9 + 3 * often(12, i * 1.7);
          line(g, pick("rgba(255,255,255,.8)", "rgba(170,196,230,.4)"), 0.8, `M${x + drifts - wide} ${-1.6 - (i % 2) * 1.8}H${x + drifts + wide}`);
        }
      },
    },
  };
};
