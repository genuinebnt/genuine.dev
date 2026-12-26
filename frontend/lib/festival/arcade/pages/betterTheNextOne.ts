import type { MakeOwnPage } from "../../costume";
import { elbow, reachOf } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { between, cellPens, goes, head, legs, neckOf, shoulderOf, trunk, type Build, type Figure, type Place, type Pose } from "./cells";

/** The ground at both sides of the gap: where the near side breaks off, where the far one begins, and how high they are. */
const [EDGE, OTHER_SIDE, TOP] = [38, 104, -12] as const;
const FEET = TOP + 1;
const GENTLEMAN = 28;
/** The island: how wide it is, and where it lies at this side and at the other. */
const [WIDE, HERE, THERE] = [26, 40, 77] as const;
/** Every twenty seconds it is here. The seconds after it has come at which it leaves, is there, comes back, and is here again. */
const TURN = 20;
const [LEAVES, IS_THERE, RETURNS, IS_HERE] = [3.2, 7.4, 12.4, 16.8] as const;
const ISLAND = waypoints([[LEAVES, HERE, 0], [IS_THERE, THERE, 0], [RETURNS, THERE, 0], [IS_HERE, HERE, 0]]);
/** The second time he puts the suitcase on it, and it goes without him; the third time it brings it back. */
const [PUTS, IS_ON, TAKES, HAS_IT] = [17.4, 19, 37.4, 39] as const;
/** Before that he steps to the very edge, so and so many cells, and after it back again. */
const NEARER = 6;
const TO_THE_EDGE = [[PUTS - 0.8, 22.4], [TAKES - 0.8, 42.4]] as const;
/** He puts his foot out before it leaves, and thinks better of it. */
const DARES = [-1.6, 18.9, 38.9, 58.4] as const;

const HAT = [
  "...bbbbbbbb...",
  "..bbbbbbbbbb..",
  "..blbbbbbbbb..",
  "..rrrrrrrrrr..",
  "bbbbbbbbbbbbbb",
  ".ggg..........",
  ".gg...........",
  ".gg...........",
];

/** Follow: the island that goes to and fro takes people across. A gentleman with a suitcase stands at the edge, one foot in the air: now! No, better the next one. */
export const betterTheNextOne: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, land, earth, lampOf } = pens;
  const far = pens.far({ day: [120, 150, 156], night: [116, 144, 182] });
  const lamp = lampOf([255, 200, 120]);
  const [suit, leather, felt] = [ramp("#5f6f8f", "#66779a"), ramp("#b8743c", "#a86f48"), ramp("#54485c", "#5d5068")];
  const build: Build = { trunk: [4.6, 5.6], leg: 4.6, arm: 4.6, legThick: 3, armThick: 3, coat: suit, sleeve: suit, trousers: suit, shoe: felt, hand: ramps.skin, shoulders: 3.8, hips: 2 };

  /** Its handle is at x, y. */
  const suitcase = (f: Figure, [x, y]: Place, flickers: number) => {
    f.limb([[x - 2, y + 2], [x - 2, y], [x + 2, y], [x + 2, y + 2]], 1, felt);
    f.box(x - 6, y + 2, 13, 8, leather, true);
    for (const dx of [-4, 4]) f.dot(x + dx, y + 2, ramps.gold.mid, 1, 8);
    // A little lantern hangs on it.
    f.box(x + 1, y + 4, 4, 5, { ...ramps.gold, mid: lamp.glass(ramps.stone.lit, flickers > 0 ? "#ffe6a0" : "#ffd98a"), lit: lamp.glass(ramps.white.lit, "#fff4cc"), dark: ramps.gold.dark });
  };

  /** His elbows point down and away from him, so that no sleeve comes up before his mouth when both hands are before his belly. */
  const armOf = (f: Figure, pose: Pose, i: 0 | 1) => {
    const from = shoulderOf(build, pose, i);
    const to = reachOf(from, pose.hands[i], 2 * build.arm);
    f.limb([from, elbow(from, to, build.arm, i ? [0.5, 1] : [-1, 0.5]), to], build.armThick, build.sleeve);
    f.ball(Math.round(to[0]) + 0.5, Math.round(to[1]) + 0.5, 1.6, 1.6, build.hand);
  };

  /** `steps` is how far he has come on his way to the edge or back, from 0 to 1, and the suitcase is at `luggage`, `onIt` of the way from the one hand over the other to the island. The hand before him `grips` it, or has let go, and `passes` draws what he passes over: before him, and in his hands. */
  const gentleman = (f: Figure, t: number, { dares, steps, luggage, onIt, grips, passes }: { dares: number; steps: number; luggage: Place; onIt: number; grips: number; passes?: () => void }) => {
    const wobble = dares > 0.5 ? Math.round(1.2 * Math.sin(t * 6)) : 0;
    const shakes = momentOf(t % TURN, [2.2], 0.9, 0.2) * Math.sin(t * 12);
    const waits = t > 23 && t < 33 ? smooth((t - 23) / 0.6) * (1 - smooth((t - 32.4) / 0.6)) : 0;
    const taps = dares < 0.1 && t % 5 > 3.4 && Math.floor(t * 4) % 2 ? 1 : 0;
    const hip: Place = [0, -8];
    // The hand behind him carries it, and passes it to the other one before him.
    const behindHim = between(between(between([-6, -8], [-11, -16 + wobble], dares), [-4, -24], waits), luggage, 1 - smooth((onIt - 0.3) / 0.2));
    const before = between(between(between([5, -8], [9, -15 - wobble], dares), [10, -15], waits), luggage, grips * smooth((onIt - 0.05) / 0.2));
    const strides = 2.6 * Math.sin(steps * TAU);
    const pose: Pose = {
      hip, feet: [[-3 + strides, -1 - Math.round(Math.max(0, strides * 0.6))], between([3 - strides, -1 - taps - Math.round(Math.max(0, -strides * 0.6))], [10, -6 + wobble], dares)],
      hands: [behindHim, before], lean: Math.round(-1.4 * dares + 3 * grips * smooth((onIt - 0.3) / 0.5)),
    };
    const isBefore = passes && onIt < 0.5;
    if (!isBefore) armOf(f, pose, 0);
    legs(f, build, pose, [-1, -1]);
    trunk(f, build, pose);
    f.shape([[pose.lean!, -17], [pose.lean! + 5, -17], [pose.lean! + 3, -11]], ramps.white);
    f.dot(pose.lean! + 2, -16, ramps.red.mid, 1, 4);
    const [nx, ny] = neckOf(build, pose);
    head(f, nx + 1 + Math.round(1.4 * shakes), ny, ramps.skin, { hair: HAT, over: 5, inks: { b: felt.mid, l: felt.lit, r: ramps.red.mid, g: ramps.grey.mid }, open: blinks(t, 11.3) * (1 - 0.8 * momentOf(t % TURN, [2.2], 0.9, 0.2)), mouth: ramps.red.dark, line: ink.edge });
    if (dares > 0.5) f.dot(nx + 4, ny - 2, ramps.red.dark, 2, 2);
    passes?.();
    if (isBefore) armOf(f, pose, 0);
    armOf(f, pose, 1);
  };

  const island = (f: Figure) => {
    const half = WIDE / 2;
    f.joined(ramps.soil, () => {
      for (let y = 0; y < 9; y++) {
        const inset = Math.round((y / 9) ** 1.6 * half * 0.9 + (y % 3 === 2 ? 1 : 0));
        for (let x = -half + inset; x < half - inset; x++) f.dot(x, y, (x * 5 + y * 3) % 11 === 0 ? ramps.soil.lit : x > half - inset - 3 || y > 6 ? ramps.soil.dark : ramps.soil.mid);
      }
    });
    f.bare(() => {
      f.dot(-half - 1, -1, ramps.grass.lit, WIDE + 2);
      f.dot(-half - 1, 0, ramps.grass.mid, WIDE + 2);
      for (let x = -half; x < half; x++) if (x % 3) f.dot(x, 1, x % 5 ? ramps.grass.mid : ramps.grass.dark);
    });
    for (const [x, high] of [[-9, 2], [7, 1], [9, 2]] as const) f.bare(() => f.dot(x, -1 - high, ramps.grass.lit, 1, high));
  };

  const hills = (x: number) => (x < -96 ? -22 : x < -70 ? -26 : x < -30 ? -20 : x < 4 ? -14 : -1);

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            land(-165, 30, hills, far.pale, 0);
            // On the other side stands a mill.
            land(82, 116, (x) => (x < 88 ? -17 : -21), far.pale, 0);
          });
          earth(-160, EDGE, () => TOP);
          earth(OTHER_SIDE, 116, () => TOP);
          for (const [x, high] of [[-60, 2], [-58, 1], [-20, 2], [-12, 1], [10, 2], [12, 1]] as const) cell(x, TOP - high, ramps.grass.lit, 1, high);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          // Far away another one goes to and fro, and never with anybody on it either.
          const small = Math.round(-58 + 22 * Math.sin((t / 60) * TAU * 3));
          for (const [dy, inset] of [[0, 0], [1, 0], [2, 2], [3, 4]] as const) cell(small + inset, -36 + dy, far.near, 13 - inset * 2);
          cell(small + 8, -39, far.near, 1, 3);
          for (let k = 0; k < 14; k++) cell(97 - Math.round(3.4 - k * 0.12), -21 - k, far.near, 2 * Math.round(3.4 - k * 0.12));
          // Its sails go round in cells, through as many pictures as cells allow.
          const turn = (t / 60) * TAU * 5;
          for (let s = 0; s < 4; s++) for (let r = 1; r < 10; r++) {
            const [dx, dy] = [Math.cos(turn + (s * TAU) / 4), Math.sin(turn + (s * TAU) / 4)];
            cell(96 + dx * r, -34 + dy * r, far.near);
            if (r > 3) cell(96 + dx * r - dy * 1.4, -34 + dy * r + dx * 1.4, far.near);
          }

          const [x] = ISLAND(u);
          const bob = Math.round(0.8 * Math.sin((t / 60) * TAU * 12));
          const isMoved = u > LEAVES && u < IS_HERE;
          const islandY = TOP + 1 + (isMoved ? bob : 0);
          figure(x + WIDE / 2, islandY, island);

          const dares = Math.max(...DARES.map((when) => smooth((t - when) / 0.7) * (1 - smooth((t - when - 3) / 0.6))));
          const steps = Math.max(...TO_THE_EDGE.map(([goesTo, comesBack]) => smooth((t - goesTo) / 0.8) * (1 - smooth((t - comesBack) / 0.8))));
          const he = Math.round(GENTLEMAN + NEARER * steps);
          // The suitcase goes from his hand to the island, over there and back again, and into his hand.
          const hangs: Place = [he - 9 - 3 * dares, FEET - 10 - 2 * dares];
          const stands: Place = [x + 7, islandY - 11];
          const onIt = smooth((t - PUTS) / (IS_ON - PUTS)) * (1 - smooth((t - TAKES) / (HAS_IT - TAKES)));
          const isCarried = (t > PUTS && t < IS_ON) || (t > TAKES && t < HAS_IT);
          const at: Place = [Math.round(hangs[0] + (stands[0] - hangs[0]) * onIt), Math.round(hangs[1] + (stands[1] - hangs[1]) * onIt - (isCarried ? 2 * Math.sin(Math.PI * onIt) : 0))];
          const grips = t < 30 ? 1 - smooth((t - IS_ON) / 0.4) : smooth((t - TAKES + 0.5) / 0.4);
          lamp.halo(pen, at[0] + 3, at[1] + 6, 20, 0.36);
          const flickers = Math.sin(t * 7);
          if (onIt <= 0) figure(0, 0, (f) => suitcase(f, at, flickers));
          const luggage: Place = [at[0] - he, at[1] - FEET];
          const isInHand = onIt > 0 && grips > 0;
          figure(he, FEET, (f) => gentleman(f, t, { dares: dares * (1 - goes(t, PUTS - 0.2, PUTS) * (1 - goes(t, IS_ON, IS_ON + 0.2))), steps, luggage, onIt, grips, passes: isInHand ? () => suitcase(f, luggage, flickers) : undefined }));
          if (onIt > 0 && !isInHand) figure(0, 0, (f) => suitcase(f, at, flickers));
        });
      },
    },
  };
};
