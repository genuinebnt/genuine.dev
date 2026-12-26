import type { MakeOwnPage } from "../../costume";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, arm, between, cellPens, head, legs, neckOf, trunk, type Build, type Figure, type Place, type Pose } from "./cells";

/** The four one can be: a knight, a dancer, a woman who lifts weights, and a turnip. */
const PLINTHS = [-34, 1, 38, 84] as const;
const [KNIGHT, DANCER, LIFTER, TURNIP] = PLINTHS;
const STEP = 7;
/** Three times a minute the frame goes round. It stays longest at the turnip. */
const TURN = 20;
const FRAME = waypoints([[5.6, TURNIP, 0], [6, LIFTER, 0], [9.4, LIFTER, 0], [9.8, DANCER, 0], [13.2, DANCER, 0], [13.6, KNIGHT, 0], [17, KNIGHT, 0], [18, TURNIP, 0]]);
/** When each of them strikes its pose, and for how long. */
const POSES = [[13.8, 2.6], [10, 2.6], [6.2, 2.6], [1.4, 2.8]] as const;

const HELMET = [
  "......rr......",
  ".....rrrr.....",
  "...rrrrr......",
  "...iiiiiii....",
  "..iliiiiiiii..",
  ".iliiiiiiiiii.",
  ".iliiiiiiiiii.",
  ".iiddddddddddd",
  ".iieeddeeddddd",
  ".iieeddeeddddd",
  ".iiiiiiddiiii.",
  ".Iiiiididiiii.",
  "..Iiiiddiiii..",
  "...IIIIIIII...",
];
const BUN = ["....hhh.......", "...hhhhh......", "....hhh.......", "...hhhhhhhh...", "..hhhhhhhhhhh.", ".hhhhhhhhhhhh.", ".hhhh.....hh..", ".hhh..........", ".hhh..........", ".hh..........."];
const SHORT = ["...hhhhhhhhh..", "..hhhhhhhhhhh.", ".hhhhhhhhhhhh.", ".hbbbbbbbbbbb.", ".hhhh.........", ".hhh..........", ".hh...........", ".hh..........."];

/** Topics: choose who you want to be. The frame that chooses has stopped at the turnip. */
export const whomWillYouBe: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, paint, turf, lampOf } = pens;
  const far = pens.far({ day: [150, 132, 156], night: [138, 132, 178] });
  const lamp = lampOf([255, 208, 110]);
  const tights = ramp("#f0b7c4", "#d99db0");
  const dress = ramp("#d8638c", "#d56c92");
  const singlet = ramp("#2f9b86", "#3fa892");
  const root = ramp("#f3e6d8", "#ded0c8");
  const common = { leg: 4.2, arm: 4.4, shoulders: 3.6, hips: 2 } as const;
  const steel: Build = { ...common, trunk: [5, 5.6], legThick: 3, armThick: 3, coat: ramps.iron, sleeve: ramps.iron, trousers: ramps.iron, shoe: ramps.iron, hand: ramps.brown };
  const dancing: Build = { ...common, trunk: [3.2, 5.2], legThick: 2, armThick: 2, coat: dress, sleeve: ramps.skin, trousers: tights, shoe: dress, hand: ramps.skin, leg: 4.7, shoulders: 2.6, hips: 1.4 };
  const lifting: Build = { ...common, trunk: [5.4, 5.6], legThick: 4, armThick: 4, coat: singlet, sleeve: ramps.brown, trousers: ramps.brown, shoe: ramps.white, hand: ramps.brown, shoulders: 5, hips: 2.6 };

  const plinth = (f: Figure) => {
    f.box(-12, -STEP, 24, 3, ramps.stone, true);
    f.box(-10, -STEP + 3, 20, STEP - 3, ramps.stone);
    f.bare(() => f.box(-6, -STEP + 4, 12, 2, { ...ramps.stone, mid: ramps.stone.dark, lit: ramps.stone.dark }));
  };
  const knight = (f: Figure, k: number, breath: number, open: number) => {
    const y = -7;
    const sword = between([8, y - 1], [7, y - 13], k);
    const pose: Pose = { hip: [0, y], feet: [[-3, -1], [3, -1]], hands: [between([-6, y - 3], [-7, y - 5], k), sword] };
    legs(f, steel, pose);
    trunk(f, steel, pose);
    f.dot(-4, y - 1, ramps.brown.dark, 9, 1);
    const tip = between([15, y - 9], [12, y - 25], k);
    f.limb([sword, tip], 2, ramps.white);
    // The guard goes across, a little way up from the hand: without it the blade could be a bone.
    const [ux, uy] = [(tip[0] - sword[0]) / Math.hypot(tip[0] - sword[0], tip[1] - sword[1]), (tip[1] - sword[1]) / Math.hypot(tip[0] - sword[0], tip[1] - sword[1])];
    const [cx, cy] = [sword[0] + 3.4 * ux, sword[1] + 3.4 * uy];
    f.limb([[cx - 2.6 * uy, cy + 2.6 * ux], [cx + 2.6 * uy, cy - 2.6 * ux]], 1.4, ramps.gold);
    arm(f, steel, pose, 1, -1);
    const [nx, ny] = neckOf(steel, pose);
    f.rows(nx - 7, ny - 13 + breath, open > 0.5 ? HELMET : HELMET.map((row) => row.replaceAll("e", "d")), { i: ramps.iron.mid, l: ramps.iron.lit, I: ramps.iron.dark, d: ink.edge, r: ramps.red.mid, e: ramps.white.lit });
    const [sx, sy] = pose.hands[0];
    f.shape([[sx - 5, sy - 5], [sx + 5, sy - 5], [sx + 5, sy + 2], [sx, sy + 7], [sx - 5, sy + 2]], ramps.blue);
    f.dot(sx - 1, sy - 4, ramps.gold.mid, 2, 8);
    f.dot(sx - 4, sy - 1, ramps.gold.mid, 8, 2);
  };
  const dancer = (f: Figure, k: number, breath: number, open: number) => {
    const y = -8 - Math.round(k);
    // Even at rest her arms are held away from her: hanging down they would be behind the skirt.
    const pose: Pose = { hip: [0, y], feet: [[-1, -1], between([2, -1], [9.8, y - 1], k)], hands: [between([-9, y - 4], [-10.6, y - 11], k), between([9, y - 4], [10.6, y - 11], k)] };
    legs(f, dancing, pose, [-1, 1]);
    for (const i of [0, 1] as const) arm(f, dancing, pose, i, i ? 1 : -1);
    trunk(f, dancing, pose);
    f.shape([[-3, y - 3], [4, y - 3], [10, y + 1 - Math.round(k)], [-9, y + 1]], tights);
    const [nx, ny] = neckOf(dancing, pose);
    head(f, nx + 1, ny + breath, ramps.skin, { hair: BUN, over: 3, inks: { h: "#6b4430" }, open: open * (1 - k), mouth: ramps.rose.mid, line: "#46293a" });
  };
  const lifter = (f: Figure, k: number, breath: number, open: number) => {
    const y = -7 + Math.round(1.4 * Math.sin(Math.PI * Math.min(1, k * 1.4)) * (k < 0.7 ? 1 : 0));
    // From before the thighs up to under the chin: as far as arms go.
    const high = y - 1 - 9 * k;
    const pose: Pose = { hip: [0, y], feet: [[-4, -1], [4, -1]], hands: [[-8, high], [8, high]] };
    legs(f, lifting, pose);
    f.box(-5, y - 10, 11, 11, singlet, true);
    const [nx, ny] = neckOf(lifting, pose);
    head(f, nx + 1, ny + breath, ramps.brown, { hair: SHORT, over: 1, inks: { h: "#2c2130", b: ramps.gold.mid }, open, mouth: ramps.red.dark, line: ink.edge });
    f.box(-12, high, 25, 1, ramps.iron);
    for (const side of [-1, 1]) {
      f.box(side * 12 - 1, high - 5, 3, 11, ramps.red);
      f.box(side * 15 - (side < 0 ? 0 : 1), high - 3, 2, 7, ramps.red);
    }
    for (const i of [0, 1] as const) arm(f, lifting, pose, i, i ? 1 : -1);
  };
  /** It does nothing but what it can. */
  const turnip = (f: Figure, k: number, sway: number, open: number) => {
    const up = (hang: Place, stands: Place): Place => between(hang, stands, k);
    for (const [hang, stands, side] of [[[-11, -21], [-8, -28], -1], [[11, -22], [8, -28], 1], [[-5, -26], [-3, -31], -1], [[6, -26], [3, -31], 1]] as const) {
      const tip = up(hang, stands);
      f.limb([[0, -17], up([side * 4, -25], [side * 2, -25]), [tip[0] + sway, tip[1]]], 3, ramps.leaf);
    }
    f.joined(root, () => {
      f.ball(0, -10, 9.4, 8, root);
      f.shape([[-4, -4], [4, -4], [1, 0], [0, 0]], root);
    });
    f.bare(() => f.ball(0, -15, 7, 3, ramps.plum));
    for (const x of [-4, 3]) {
      if (open > 0.5 && k < 0.5) {
        f.dot(x, -11, ink.dark, 2, 3);
        f.dot(x + 1, -11, ramps.white.lit);
      } else f.dot(x, -9, ink.dark, 3, 1);
    }
    f.dot(-1, -6, root.line, 3, 1);
  };

  /** Four corners and an arrow over them. */
  const frame = (f: Figure, bounce: number) => {
    const gold = { ...ramps.gold, mid: lamp.glass(ramps.gold.mid, "#ffd86a") };
    for (const side of [-1, 1]) {
      const x = side < 0 ? -19 : 17;
      f.joined(gold, () => {
        f.box(x, -43, 2, 7, gold);
        f.box(side < 0 ? -19 : 13, -43, 6, 2, gold);
      });
      f.joined(gold, () => {
        f.box(x, -6, 2, 7, gold);
        f.box(side < 0 ? -19 : 13, -1, 6, 2, gold);
      });
    }
    f.shape([[-4, -45 + bounce], [5, -45 + bounce], [0.5, -40 + bounce]], gold);
  };

  const crowd = () => {
    const q = seeded(5);
    for (let row = 0; row < 3; row++) {
      cell(-165, -14 - row * 6, far.pale, 281, 12 + row * 6);
      for (let x = -160; x < 112; x += 6 + Math.floor(q() * 4)) paint(x, -14 - row * 6, [".x.", "xxx", "xxx"], q() < 0.5 ? far.pale : far.near);
    }
  };
  const pole = (x: number) => cell(x, -44, far.near, 1, 18);

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            crowd();
            for (const x of [-98, -56, 62]) pole(x);
            for (const x of [-98, -56]) paint(x + 1, -37, ["xxx.......", "xxxxxxx...", "xxxxxxxxxx", "xxxxxxx...", "xxx......."], far.near);
          });
          turf();
          for (const x of PLINTHS) figure(x, FLOOR, plinth);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          for (let i = 0; i < 11; i++) cell(63 + i, -42 + Math.round(1.3 * Math.sin((t / 60) * TAU * 26 - i * 0.7) * Math.min(1, i / 3)) + Math.round(i * 0.18), far.near, 1, Math.max(1, 5 - Math.round(i * 0.4)));
          const [at] = FRAME(u);
          lamp.halo(pen, at, -26, 26, 0.24, 1, true);
          const strikes = (i: number) => smooth((u - POSES[i][0]) / 0.7) * (1 - smooth((u - POSES[i][0] - POSES[i][1]) / 0.6));
          const breath = (i: number) => Math.round(0.5 + 0.5 * Math.sin((t / 60) * TAU * (14 + i) + i * 2));
          const stand = FLOOR - STEP;
          figure(KNIGHT, stand, (f) => knight(f, strikes(0), breath(0), blinks(t, 5)));
          figure(DANCER, stand, (f) => dancer(f, strikes(1), breath(1), blinks(t, 8)));
          figure(LIFTER, stand, (f) => lifter(f, strikes(2), breath(2), blinks(t, 13)));
          figure(TURNIP, stand, (f) => turnip(f, strikes(3), breath(3), blinks(t, 16.4)));
          figure(at, FLOOR, (f) => frame(f, Math.round(0.5 + 0.5 * Math.sin((t / 60) * TAU * 60))));
        });
      },
    },
  };
};
