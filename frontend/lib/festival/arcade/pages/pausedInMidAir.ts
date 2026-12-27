import type { MakeOwnPage } from "../../costume";
import { TAU, smooth } from "../../look";
import { blinks, momentOf } from "../../small";
import { dithered } from "../pixels";
import { FLOOR, arm, between, cellPens, legs, neckOf, trunk, turning, type Build, type Figure, type Place, type Pose } from "./cells";

/** Where it hangs, how high its feet are over the grass there, and where it lands at both sides. */
const [MIDDLE, HIGH, REACH] = [26, 11, 26] as const;
/** The sign: two bars. */
const [BARS, BAR_TOP] = [66, -45] as const;
/** Three times a minute the game goes on for five seconds: the sandwich is put away, the bars fade, it lands, turns round, jumps over to the other side, turns round, and is in the air again. */
const TURN = 20;
const [WIPES, POSES, GOES_ON, LANDS, TURNS, JUMPS, OVER, TURNS_BACK, JUMPS_AGAIN, PAUSED, UNPACKS] = [7.4, 11.2, 13, 13.7, 14.3, 15.2, 16.5, 16.9, 17.8, 18.4, 18.9] as const;
/** Where the butterfly hangs. */
const BUTTERFLY = [82, -14] as const;
const BITES = [0.4, 3, 5.4, 9.6, 19.6] as const;

const HEAD = [
  "..bbbb............",
  ".bbppbbb..........",
  ".bbpppbbbb........",
  "..bbbppppbb.......",
  "....bbbpppbb......",
  "......bbbbbbbbb...",
  "......llbbbbbbbb..",
  ".....llbbbbbbbbbb.",
  ".....lbbbeibbbeib.",
  ".....bbbbeebbbeeb.",
  ".....bbbbeebbbeeb.",
  ".....Bbbbbbbwwnnw.",
  ".....BBbbbbwwwwww.",
  "......BBbbbwwtww..",
  "........BBbbww....",
];

const FRONT = [
  "..bb......bb..",
  "..bpb....bpb..",
  "..bpb....bpb..",
  "..bpb....bpb..",
  "..bpbb..bbpb..",
  "...bbbbbbbb...",
  "..lbbbbbbbbb..",
  ".llbbbbbbbbbb.",
  ".lbeibbbbeibb.",
  ".bbeebbbbeebb.",
  ".bbeebnnbeebb.",
  ".Bbwwwwwwwwbb.",
  ".BBwwwttwwwBB.",
  "..BBwwwwwwBB..",
  "....BBBBBB....",
];

/** The glossary: what ‖ means. The hare hangs in the air in the middle of its jump, and everything stands still. It has taken out a sandwich. */
export const pausedInMidAir: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, land, turf } = pens;
  const far = pens.far({ day: [112, 146, 172], night: [112, 144, 190] });
  const fur = ramp("#b98a62", "#ac8468", "#5a3040");
  const vest = ramp("#5a9e6c", "#5da077");
  const bar: Parameters<Figure["box"]>[4] = { ...ramps.gold, line: ink.edge };
  const build: Build = { trunk: [4.8, 5.6], leg: 5, arm: 4.4, legThick: 3, armThick: 3, coat: vest, sleeve: vest, trousers: fur, shoe: fur, hand: fur, shoulders: 3.6, hips: 2.4 };

  /** `air` is how much it is in the pose of its jump, `lunch` how much of the sandwich is out. */
  const hare = (f: Figure, { air, squash, lunch, bite, chews, wipe, down, open, isFront }: { isFront: boolean; air: number; squash: number; lunch: number; bite: number; chews: number; wipe: number; down: number; open: number }) => {
    const y = -9 + Math.round(3 * squash);
    // The tip of it goes to the mouth and no higher, for right above it are the nose and the eyes.
    const holds: Place = [7, y - 4 - 4 * bite];
    const hand = (i: 0 | 1): Place => {
      const jumping: Place = i ? [11, y - 9] : [-9, y - 6];
      const standing: Place = [i ? 5 : -5, y - 2];
      const moving = between(standing, jumping, air);
      const eats: Place = [holds[0] + (i ? 3 : -2), holds[1] + 1];
      return i ? between(between(moving, eats, lunch), [10, y - 12], wipe) : between(moving, eats, lunch);
    };
    const pose: Pose = { hip: [0, y], feet: [between([-3, -1], [-9.6, -3.4], air), between([3, -1], [9, -5], air)], hands: [hand(0), hand(1)], lean: Math.round(1 + air) };
    if (!isFront) f.ball(-6, y, 2.6, 2.6, ramps.white);
    arm(f, build, pose, 0, 1);
    legs(f, build, pose, [1, -1]);
    trunk(f, build, pose);
    f.bare(() => f.ball(pose.lean! + 1, y - 5, 2.6, 4, ramps.white));
    const [nx, ny] = neckOf(build, pose);
    const nod = Math.round(2 * down) + chews;
    const face = isFront ? FRONT : HEAD.map((row, j) => (j < 8 || j > 10 || open > 0.5 ? row : j < 10 ? row.replace(/[ei]/g, "b") : row));
    f.rows(nx - (isFront ? 7 : 11), ny - 14 + nod, face, { b: fur.mid, B: fur.dark, l: fur.lit, p: ramps.rose.lit, w: ramps.white.mid, e: ink.dark, i: ramps.white.lit, n: ramps.rose.mid, t: ramps.red.dark });
    if (lunch > 0.35) {
      const w = Math.round(12 * lunch);
      const [x, top] = [Math.round(holds[0]) - 1, Math.round(holds[1]) - 4];
      f.rows(x, top, ["..cccc..GG.", "ccccCccCGGGG", "cCccccccGGG.", "..cccc...GG."].map((row) => row.slice(0, w)), { c: ramps.fur.lit, C: ramps.fur.dark, G: ramps.leaf.lit });
    }
    arm(f, build, pose, 1, 1);
  };

  const cliff = (x: number) => (x < -108 ? -34 : x < -98 ? -38 : x < -70 ? -36 : x < -60 ? -40 : x < -44 ? -30 : x < -30 ? -20 : x < -14 ? -12 : -7);
  /** What falls between the rocks, `on` cells further down than when the page opened. */
  const waterfall = (on: number) => {
    for (let x = -96; x < -72; x++)
      for (let y = -36; y < -6; y++) {
        const [strand, at] = [((x * 7) % 5) + ((x * 3) % 4), (((y - on + x * 5) % 13) + 13) % 13];
        cell(x, y, at < 3 + (strand & 3) ? far.hint([120, 176, 226], 0.42) : at < 7 ? far.near : far.pale);
      }
    for (let x = -100; x < -68; x++) cell(x, -7 - ((((x * 5 + on) % 13) + 13) % 13 < 4 ? 1 : 0), far.hint([150, 196, 236], 0.36), 1, 3);
  };

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            land(-165, 116, cliff, far.pale);
            for (const [x, y, w] of [[-130, -28, 9], [-118, -18, 7], [-66, -34, 6], [-56, -24, 8], [-40, -14, 6]] as const) cell(x, y, far.near, w, 2);
          });
          turf();
        });
      },
      moves(g, t) {
        onSheet(g, () => {
          const u = t % TURN;
          // It falls by whole patterns while the game goes on, so that it stands where it stood.
          const falls = Math.round(65 * Math.min(1, Math.max(0, (u - GOES_ON - 0.4) / (PAUSED - GOES_ON - 0.4))));
          waterfall(falls);

          // The bars come and go in single cells.
          const on = 1 - smooth((u - GOES_ON) / 0.6) * (1 - smooth((u - PAUSED - 0.1) / 0.5));
          for (const side of [0, 1]) figure(BARS + side * 11, BAR_TOP, (f) => f.box(0, 0, 6, 20, bar));
          if (on < 1) for (let j = BAR_TOP - 1; j < BAR_TOP + 22; j++) for (let i = BARS - 1; i < BARS + 19; i++) if (!dithered(i, j, on)) cell(i, j, undefined);

          const hop = (from: number, to: number) => Math.min(1, Math.max(0, (u - from) / (to - from)));
          const [down, over, again] = [hop(GOES_ON + 0.2, LANDS), hop(JUMPS, OVER), hop(JUMPS_AGAIN, PAUSED)];
          const x = MIDDLE + REACH * (down - 2 * over + again);
          const y = u < LANDS ? HIGH * (1 - down * down) : u < JUMPS_AGAIN ? 1.1 * HIGH * 4 * over * (1 - over) : HIGH * again * (2 - again);
          const looks = u < OVER ? turning(u, TURNS, 0.7) : -turning(u, TURNS_BACK, 0.7);
          const jumping = Math.max(1 - smooth((u - LANDS) / 0.15), smooth((u - JUMPS) / 0.25) * (1 - smooth((u - OVER) / 0.15)), smooth((u - JUMPS_AGAIN) / 0.25));
          const squash = momentOf(u, [LANDS, JUMPS - 0.35, OVER, JUMPS_AGAIN - 0.35], 0.2, 0.15);
          const lunch = 1 - smooth((u - POSES) / 0.6) * (1 - smooth((u - UNPACKS) / 0.6));
          figure(x, FLOOR - y, (f) => hare(f, { air: jumping, squash, lunch, bite: momentOf(u, BITES, 0.8, 0.4), chews: BITES.some((when) => u > when + 1.2 && u < when + 2.4) && u % 0.6 < 0.3 ? 1 : 0, wipe: momentOf(u, [WIPES], 1.2, 0.4) * (0.8 + 0.2 * Math.sin(u * 14)), down: momentOf(u, [2, 6.6], 0.9, 0.3), open: blinks(u, 4.6), isFront: Math.abs(looks) < 0.6 }), looks < 0);

          // What was in the air when somebody pressed the button is there still: a butterfly, and grass from under its feet.
          const flies = Math.min(1, Math.max(0, (u - GOES_ON - 0.3) / (PAUSED - GOES_ON - 0.3)));
          const isFlying = flies > 0 && flies < 1;
          const wings = isFlying && Math.floor(u * 9) % 2 ? 2 : 4;
          const [bx, by] = [BUTTERFLY[0] + 12 * Math.sin(flies * TAU * 2), BUTTERFLY[1] - 7 * Math.sin(flies * TAU * 3)];
          cell(bx - wings, by - 4, ramps.rose.mid, wings, 3);
          cell(bx - Math.min(wings, 3), by - 1, ramps.rose.dark, Math.min(wings, 3), 2);
          cell(bx + 1, by - 4, ramps.rose.mid, wings, 3);
          cell(bx + 1, by - 1, ramps.rose.dark, Math.min(wings, 3), 2);
          cell(bx, by - 4, ink.edge, 1, 6);cell(bx - 1, by - 5, ink.edge);cell(bx + 1, by - 5, ink.edge);
          for (const [dx, high] of [[-9, 5], [-3, 8], [4, 4], [9, 7]] as const) {
            const left = u < LANDS ? 1 - Math.max(0, (u - GOES_ON - 0.2) / 0.4) : u > JUMPS_AGAIN + 0.1 ? Math.min(1, (u - JUMPS_AGAIN - 0.1) / 0.5) : 0;
            if (left > 0) cell(MIDDLE + dx, FLOOR - 1 - high * left, dx % 2 ? ramps.grass.lit : ramps.grass.dark, 1, 2);
          }
        });
      },
    },
  };
};
