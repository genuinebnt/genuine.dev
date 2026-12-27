import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, arm, cellPens, goes, legs, neckOf, trunk, type Build, type Figure, type Place, type Pose } from "./cells";

/** The bar, from its first cell to its open end, the size of a cell in it, and how high it lies on its trestles. */
const [BAR, END, DEEP] = [-30, 50, -8] as const;
const [WIDE, TALL] = [10, 12];
/** Where the last cell is when it is in, and where it lies when it has slid out and down the plank. */
const [IN, AT_FEET] = [END - WIDE, 64] as const;
const SEATED = 86;
/** Three times a minute it is lunch. The seconds: the paper is folded, the last cell is pushed in, hands are wiped, the mole sits and unpacks, and the cell slides out. */
const TURN = 20;
const [FOLDS, DOWN, PUSHES, FULL, BACK, SITS, UNPACKS, SLIDES] = [7.2, 8.4, 9.4, 11.8, 13, 14.6, 15.6, 16.6] as const;
const BITES = [1.2, 3.8, 6, 19.4] as const;
/** How high the plank is at x. */
const plank = (x: number) => DEEP * Math.min(1, Math.max(0, (AT_FEET - x) / (AT_FEET - END)));
const cellAt = waypoints([[PUSHES, AT_FEET, 0], [FULL, IN, 0], [SLIDES, IN, 0], [SLIDES + 0.8, IN + 3, 0], [SLIDES + 2.2, AT_FEET, 0]]);

const HEAD = [
  ".....hhhhhh........",
  "...hhhhhhhhhh......",
  "..hiihhhhhhhhooo...",
  "..hihhhhhhhhhoLo...",
  "..hhhhhhhhhhhooo...",
  ".HHHHHHHHHHHHHHH...",
  "..mmmmmmmmmmmmm....",
  ".mmllmmmmmmmmmmm...",
  ".mmlmmmmmeemmmmmm..",
  "mmmmmmmmmeemmmmmmpp",
  "mmmmmmmmmmmmmmmmmpp",
  "mMmmmmmmmmmmmmwwwp.",
  ".MMmmmmmmmmmwwwww..",
  "..MMMmmmmmmwwww....",
  "....MMMMMMMM.......",
];

/** The page of one series: the loading bar is filled by hand. Only the last cell is missing, and now it is lunch. */
export const lunchAtTheLastCell: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, figure, cell, onSheet, behind, land, turf, lampOf } = pens;
  const far = pens.far({ day: [168, 140, 120], night: [140, 126, 160] });
  const lamp = lampOf([255, 214, 130]);
  const coat = pens.ramp("#5d5468", "#6d6484");
  const denim = ramps.blue;
  const paw = pens.ramp("#f0a08c", "#e09a8c");
  const bread = pens.ramp("#dba262", "#cf9c66");
  const build: Build = { trunk: [6, 6.4], leg: 4.8, arm: 5, legThick: 3, armThick: 3, coat, sleeve: coat, trousers: coat, shoe: paw, hand: paw, shoulders: 3.6, hips: 2.4 };

  const block = (f: Figure) => {
    f.box(0, -TALL, WIDE, TALL, denim);
    f.bare(() => f.box(2, 2 - TALL, WIDE - 4, TALL - 4, { ...denim, lit: denim.dark, dark: denim.lit }));
    f.dot(2, 2 - TALL, ramps.white.lit, 2, 1);
  };
  const lunch = (f: Figure, [x, y]: Place, eaten: number, folded: number) => {
    const w = 11 - eaten - Math.round(folded * 4);
    if (folded < 0.5) {
      f.rows(x, y - 6, [".bbbbbbbbb.", "bbbbbbbbbbb", "ggGggGggGgg", "rrrrrrrrrrr", "yyyyyyyyyyy", "BBBBBBBBBBB"].map((row, j) => row.slice(0, w - (j % 2))), { b: bread.lit, B: bread.mid, g: ramps.leaf.mid, G: ramps.leaf.lit, r: ramps.rose.mid, y: ramps.gold.lit });
    }
    f.box(x, folded < 0.5 ? y : y - 3, folded < 0.5 ? 7 : w, folded < 0.5 ? 2 : 5, ramps.white);
  };

  const mole = (f: Figure, u: number) => {
    const stands = smooth((u - DOWN) / 0.8) * (1 - smooth((u - SITS) / 0.8));
    const isPushing = smooth((u - PUSHES + 0.3) / 0.4) * (1 - smooth((u - FULL) / 0.4));
    const walks = u > PUSHES && u < FULL ? (u - PUSHES) * 8 : u > BACK && u < SITS ? (u - BACK) * -8 : 0;
    const hip: Place = [0, -9 + 2 * stands - (walks ? Math.abs(Math.sin(walks)) : 0)];
    const y = hip[1];
    const foot = (i: 0 | 1): Place => {
      const phase = walks + (i ? Math.PI : 0);
      const stood: Place = walks ? [4 * Math.cos(phase), -1 - 2.4 * Math.max(0, Math.sin(phase))] : [i ? 3 : -3, -1];
      const hung: Place = [i ? 6 : 2, -2.4 + Math.round(Math.sin(u * 2.4 + i * 2) * 0.8)];
      return [hung[0] + (stood[0] - hung[0]) * stands, hung[1] + (stood[1] - hung[1]) * stands];
    };
    const bite = momentOf(u, BITES, 0.6, 0.3);
    const wipes = momentOf(u, [FULL + 0.1], 0.9, 0.2) * Math.sin(u * 14);
    const holds: Place = [8, y - 4 - 6 * bite];
    const hand = (i: 0 | 1): Place => {
      const rests: Place = [holds[0] + (i ? 4 : -2), holds[1]];
      const idle: Place = [i ? 6 : 3, y - 3 + (i ? 1 : -1) * 1.6 * wipes];
      const at = [0, 1].map((k) => rests[k] + (idle[k] - rests[k]) * stands);
      return [at[0] + (9 + i - at[0]) * isPushing, at[1] + (y - 5 + i * 3 - at[1]) * isPushing];
    };
    const pose: Pose = { hip, feet: [foot(0), foot(1)], hands: [hand(0), hand(1)], lean: 1 + Math.round(2 * isPushing) };
    arm(f, build, pose, 0, 1);
    legs(f, build, pose, [-1, -1]);
    trunk(f, build, pose);
    const [nx, ny] = neckOf(build, pose);
    const looks = Math.round(2 * momentOf(u, [SLIDES + 2], 1.2, 0.4) + (u % 1 < 0.5 && (u < 0.9 || (u > 2.4 && u < 6)) ? 1 : 0));
    const shut = blinks(u, 5) < 0.5 || bite > 0.6;
    f.rows(nx - 9, ny - 13 + looks, shut ? HEAD.map((row) => row.replace("ee", "mm")) : HEAD, { h: ramps.gold.mid, i: ramps.gold.lit, H: ramps.gold.dark, o: ramps.iron.dark, L: lamp.glass(ramps.white.lit, "#fff2b8"), m: coat.mid, M: coat.dark, l: coat.lit, w: ramps.skin.lit, e: ink.dark, p: paw.mid });
    if (shut) f.dot(nx, ny - 4 + looks, ink.dark, 2, 1);
    const unfolded = 1 - smooth((u - FOLDS) / 0.8) * (1 - smooth((u - UNPACKS) / 0.8));
    if (unfolded > 0.1) lunch(f, [Math.round(holds[0]) - 2, Math.round(holds[1]) - 1], u > UNPACKS ? (u > 19.7 ? 1 : 0) : 1 + [1.5, 4.1, 6.3].filter((when) => u > when).length, 1 - unfolded);
    arm(f, build, pose, 1, 1);
    return [nx + 5, ny - 9] as const;
  };

  const barrow = (f: Figure) => {
    f.limb([[-6, -7], [-14, -10]], 2, ramps.wood);
    f.limb([[-5, -5], [-7, -1]], 2, ramps.wood);
    f.limb([[3, -6], [12, -4]], 2, ramps.wood);
    f.ball(13.5, -4, 4, 4, ramps.iron);
    f.bare(() => f.ball(13.5, -4, 1.2, 1.2, ramps.white));
    f.shape([[-9, -11], [12, -11], [8, -4], [-6, -4]], ramps.wood);
  };
  const trough = (f: Figure) => {
    for (const x of [BAR + 4, 8, END - 4]) f.box(x, DEEP + 2, 3, -DEEP - 2, ramps.iron);
    f.shape([[END - 1, DEEP], [END + 1, DEEP], [AT_FEET + 1, 0], [AT_FEET - 4, 0]], ramps.wood);
    f.box(BAR - 2, DEEP, END - BAR + 2, 2, ramps.iron);
    f.box(BAR - 2, DEEP - TALL - 2, END - BAR + 2, 2, ramps.iron);
    f.box(BAR - 3, DEEP - TALL - 2, 3, TALL + 4, ramps.iron);
  };
  /** The quarry goes down in steps, and one step is only half cut. */
  const quarry = (x: number) => (x < -120 ? -30 : x < -96 ? -24 : x < -70 ? -18 : x < -8 ? -10 : x < 18 ? -17 : x < 52 ? -25 : x < 84 ? -32 : -26);

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            land(-165, 116, quarry, far.pale);
            for (let x = -165; x < 116; x += 10) for (let y = quarry(x) + 5; y < FLOOR; y += 9) if ((x * 3 + y) % 4) cell(x, y, far.near, 6, 1);
            for (let y = -46; y < -10; y++) cell(-34, y, y % 3 ? far.near : far.pale, 2);
          });
          turf();
          cell(IN, FLOOR + DEEP - TALL, ink.edge, WIDE, TALL);
          for (let x = BAR; x < IN; x += WIDE) figure(x, FLOOR + DEEP, block);
          figure(SEATED + 3, FLOOR, barrow);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          // The crane turns: its arm grows short, points away, and is long at the other side.
          const jib = Math.round(20 * Math.cos((t / 60) * TAU * 2));
          cell(Math.min(-33, -33 + jib), -45, far.near, Math.abs(jib) + 1, 2);
          cell(-33 - Math.round(jib / 4), -45, far.near, 3, 4);
          cell(-33 + jib, -43, far.near, 1, 8 + Math.round(3 * Math.sin((t / 60) * TAU * 4)));
          cell(-35 + jib, -35 + Math.round(3 * Math.sin((t / 60) * TAU * 4)), far.near, 5, 5);
          const [last] = cellAt(u);
          const isAway = u > PUSHES && u < SITS;
          const beside = u < FULL ? last : IN;
          const at = isAway ? goes(u, BACK, SITS, beside + WIDE + 11, SEATED - 5) : SEATED - 5 * smooth((u - DOWN) / 0.8) * (1 - smooth((u - SITS) / 0.8));
          const up = u > DOWN && u < SITS + 0.8 ? plank(at - 3) : 0;
          lamp.halo(pen, at - 6, -31 + up, 21, 0.36);
          // When all of them are in, a light runs along the bar once.
          const runs = (u - FULL) / 1.1;
          if (runs > 0 && runs < 1) for (let k = 0; k < 8; k++) if (Math.abs(k / 8 - runs) < 0.12) cell(BAR + k * WIDE + 2, FLOOR + DEEP - TALL + 2, denim.lit, WIDE - 4, TALL - 4);
          figure(last, FLOOR + (last > IN ? plank(last + WIDE / 2) : DEEP), block);
          figure(0, FLOOR, trough);
          figure(at, FLOOR + up, (f) => mole(f, u), true);
        });
      },
    },
  };
};
