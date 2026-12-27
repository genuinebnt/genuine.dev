import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { elbow } from "../../joints";
import { between, cellPens, legs, neckOf, shoulderOf, trunk, type Build, type Figure, type Place, type Pose } from "./cells";

/** How high the ground is, how deep the path in it has become, and where that begins and ends. */
const [TOP, DEEP, PATH] = [-14, -4, [6, 74]] as const;
/** Where the guard turns back, and where a wall is within reach of its finger. */
const [LEFT, RIGHT] = [22, 58] as const;
/** Every twenty seconds: over, a finger on the wall, back, a finger on the wall, twice, and once a cell of dust is wiped off the edge. */
const TURN = 20;
const WAY = waypoints([[1.5, RIGHT, 0], [2.5, RIGHT, 0], [5.9, LEFT, 0], [6.9, LEFT, 0], [10.3, RIGHT, 0], [14, RIGHT, 0], [17.4, LEFT, 0], [18.4, LEFT, 0]]);
const [FIRST, WIPES] = [42.6, 11.6] as const;
const [ARRIVES, SETS_OFF] = [1.5, 18.4] as const;
const TOUCHES = [[1.3, 1], [5.7, 0], [10.1, 1], [17.2, 0]] as const;
const STEP = 5.2;
/** Where the lantern is held up, `k` of the way from the left hand over to the right one, before the belly. */
const lanternAt = (k: number): Place => [-14 + 28 * k, -19 + 5 * Math.sin(Math.PI * k)];

/** A cap as high as the head, for it guards something important. */
const HEAD = [
  "....cccccccc....",
  "...cCCcccccck...",
  "..cCCccccccckk..",
  "..cCccccccccck..",
  ".ccCcccccccccck.",
  ".cccccccccccckk.",
  ".cccccccccccckk.",
  ".ccccccccccckkk.",
  ".kkkkkkkkkkkkkk.",
  ".ffffffffffffff.",
  "ffflffffffffffFf",
  "ffffffffffffffFf",
  "ffffffffffffffFf",
  "ffffffffffffffFf",
  "fffffffffffffFFf",
  "ffmmmmmmmmmmmmFf",
  ".fftfffffffftFF.",
  "..FFffffffffFF..",
  "....FFFFFFFF....",
];

/** The status page: the guard goes five steps to the right and five to the left, as always. It has done so for such a long time that it stands in its path up to the knees. */
export const wornPath: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, land, earth, lampOf } = pens;
  const far = pens.far({ day: [138, 128, 158], night: [130, 128, 182] });
  const lamp = lampOf([255, 200, 116]);
  const fur = ramp("#62b3a2", "#5aa79c");
  const jacket = ramp("#d5483f", "#cf5450");
  const trousers = ramp("#4d4a78", "#5b5c92");
  const cap = ramp("#51465c", "#615c80");
  const build: Build = { trunk: [7.4, 6.6], leg: 5, arm: 6, legThick: 4, armThick: 4, coat: jacket, sleeve: jacket, trousers, shoe: fur, hand: fur, shoulders: 6.4, hips: 3.4 };

  const guard = (f: Figure, t: number, step: number, reaches: readonly [number, number], wipe: number, looks: number, tail: number, passed: number) => {
    const lift = step ? Math.abs(Math.sin(step)) : 0;
    const hip: Place = [0, -8 - Math.round(lift)];
    const foot = (i: 0 | 1): Place => {
      const phase = step + (i ? Math.PI : 0);
      return step ? [(i ? 2.4 : -2.4) + 5 * Math.cos(phase), -1 - 3 * Math.max(0, Math.sin(phase))] : [i ? 4 : -4, -1];
    };
    const swings = step ? 3 * Math.cos(step) : 0;
    const wall = (i: 0 | 1): Place => [i ? 16 : -16, -17];
    const rests = (i: 0 | 1): Place => [i ? 9 - swings : -9 - swings, -8];
    // One hand is for the wall and the other one holds up the lantern, and between the two walls it is passed over.
    const holds = (i: 0 | 1): Place => {
      const over = i ? 1 - passed : passed;
      return over < 0.5 ? lanternAt(passed) : between(lanternAt(0.5), rests(i), smooth((over - 0.5) / 0.4));
    };
    const hand = (i: 0 | 1): Place => {
      const [a, b] = [holds(i), wall(i)];
      const at: Place = [a[0] + (b[0] - a[0]) * reaches[i], a[1] + (b[1] - a[1]) * reaches[i]];
      // The dust lies on the edge of the path, behind it.
      return i ? [at[0] + (12 + 2 * Math.sin(t * 6) - at[0]) * wipe, at[1] + (-13 - at[1]) * wipe] : at;
    };
    const pose: Pose = { hip, feet: [foot(0), foot(1)], hands: [hand(0), hand(1)], lean: Math.round(looks * 0.8) };
    f.limb([[-5 * tail, hip[1]], [-9 * tail, hip[1] + 4], [-13 * tail, hip[1] + 6], [-15 * tail, hip[1] + 5]], 2, fur);
    legs(f, build, pose);
    trunk(f, build, pose);
    // A jacket with golden buttons and a white belt, as it is right for this.
    for (const y of [11, 8, 5]) f.dot(pose.lean! + looks, hip[1] - y, ramps.gold.lit, 2, 2);
    f.box(-8, hip[1] - 2, 17, 2, ramps.white);
    f.dot(-1 + looks, hip[1] - 2, ramps.gold.mid, 4, 2);
    const lantern = lanternAt(passed);
    const [lx, ly] = [Math.round(lantern[0] + 0.8 * Math.sin((t * Math.PI * 2) / 3)), Math.round(lantern[1]) + 1];
    f.box(lx - 1, ly, 2, 2, ramps.gold);
    f.box(lx - 3, ly + 2, 6, 1, ramps.gold);
    f.box(lx - 3, ly + 3, 6, 6, { ...ramps.gold, mid: lamp.glass(ramps.white.mid, "#ffd98a"), lit: lamp.glass(ramps.white.lit, "#fff2c4"), dark: lamp.glass(ramps.stone.lit, "#f0b45c") });
    f.box(lx - 4, ly + 9, 8, 2, ramps.gold);
    f.dot(lx - 1, ly + 6, ramps.gold.mid, 2, 3);
    f.dot(lx - 1, ly + 4, lamp.glass(ramps.gold.lit, "#ffffff"), 2, 2);
    for (const i of [0, 1] as const) {
      const [from, to] = [shoulderOf(build, pose, i), pose.hands[i]];
      f.limb([from, elbow(from, to, build.arm, [i ? 0.6 : -0.6, 0.8]), to], build.armThick, build.sleeve);
      f.ball(Math.round(to[0]) + 0.5, Math.round(to[1]) + 0.5, 1.6, 1.6, build.hand);
      if (reaches[i] > 0.5) f.limb([pose.hands[i], [pose.hands[i][0] + (i ? 4 : -4), pose.hands[i][1]]], 1, fur);
      if (i && wipe > 0.5) f.limb([pose.hands[i], [pose.hands[i][0] + 3, pose.hands[i][1]]], 1, fur);
    }
    const [nx, ny] = neckOf(build, pose);
    const [hx, hy] = [nx + Math.round(looks), ny - 10];
    for (const side of [-1, 1]) f.limb([[hx + side * 6, hy + 5], [hx + side * 9, hy + 3], [hx + side * 11, hy + 5]], 3, fur);
    f.rows(hx - 8, hy - 7, HEAD, { c: cap.mid, C: cap.lit, k: cap.dark, f: fur.mid, l: fur.lit, F: fur.dark, m: ink.dark, t: ramps.white.lit });
    // One eye is enough for this.
    const isOpen = blinks(t, 8.7) > 0.5;
    if (isOpen) {
      f.ball(hx + 0.5 + looks, hy + 5, 3.6, 3, { lit: ramps.white.lit, mid: ramps.white.lit, dark: ramps.white.mid, line: fur.line });
      f.dot(hx + looks * 2, hy + 4 + Math.round(wipe), ink.dark, 2, 3);
      f.dot(hx + 1 + looks * 2, hy + 4 + Math.round(wipe), ramps.white.lit);
    } else f.dot(hx - 2 + looks, hy + 5, fur.line, 6, 1);
  };

  /** Down into the path by a step at each end, and there it is quite flat. */
  const ground = (x: number) => {
    const inside = Math.min(x - PATH[0], PATH[1] - x);
    return inside <= 0 ? TOP : Math.max(TOP, Math.min(DEEP, TOP + 3 * inside));
  };
  const wall = (f: Figure) => {
    f.box(0, -26, 12, 26, ramps.stone);
    f.bare(() => {
      for (let y = 5; y < 26; y += 5) {
        f.dot(1, -26 + y, ramps.stone.dark, 10);
        for (let x = 3 + ((y / 5) % 2) * 4; x < 11; x += 7) f.dot(x, -30 + y, ramps.stone.dark, 1, 4);
      }
    });
    for (const x of [0, 5, 10]) f.box(x - 0.4, -29, 3, 3, ramps.stone);
  };

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            land(-165, 116, (x) => (x < -40 ? -16 : -19), far.pale, 0);
            // Mountains in steps of two cells: nobody has ever come over them, and that is what is guarded.
            for (const [x, high] of [[-99, 30], [-66, 42], [-36, 32]] as const) for (let y = 0; y < high; y += 2) cell(x - (high - y) * 0.7, -y - 2, far.near, (high - y) * 1.4, 2);
            for (const [x, high] of [[-99, 30], [-66, 42], [-36, 32]] as const) for (let y = 0; y < 8; y += 2) cell(x - (y + 2) * 0.7 + (y === 6 ? 2 : 0), y - high, far.pale, (y + 2) * 1.4 - (y === 6 ? 5 : 0), 2);
            // A hut at their foot, and in it somebody who goes to bed late.
            cell(-70, -27, far.pale, 14, 9);
            for (let y = 0; y < 5; y++) cell(-68 + (y < 3 ? 4 - 2 * y : -2 * (y - 2)), -32 + y, far.pale, y < 3 ? 2 + 4 * y : 10 + 4 * (y - 2), 1);
          });
          earth(-160, 116, ground, (x) => ground(x) > TOP);
          figure(PATH[0] - 17, TOP + 1, wall);
          figure(PATH[1] + 5, TOP + 1, wall);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          // One window goes on for a while, and off again.
          const on = smooth((t - 21) / 0.8) * (1 - smooth((t - 47) / 0.8));
          cell(-65, -24, far.window([255, 206, 130], 0.12 + 0.34 * on), 4, 4);

          // The page opens in the middle of a way, so that one is cut in two.
          const whereAt = (when: number) => (when < ARRIVES ? FIRST + ((RIGHT - FIRST) * when) / ARRIVES : when > SETS_OFF ? LEFT + ((FIRST - LEFT) * (when - SETS_OFF)) / (TURN - SETS_OFF) : WAY(when)[0]);
          const x = whereAt(u);
          const isWalking = u < ARRIVES || u > SETS_OFF || Math.abs(x - whereAt(u + 0.05)) > 0.04;
          const reach = (side: 0 | 1) => Math.max(0, ...TOUCHES.filter(([, i]) => i === side).map(([when]) => smooth((u - when) / 0.4) * (1 - smooth((u - when - 1) / 0.4))));
          const wipe = smooth((u - WIPES) / 0.5) * (1 - smooth((u - WIPES - 1.7) / 0.4));
          const turned = (when: number, long = 0.5) => 1 - 2 * smooth((when - 2.4) / long) + 2 * smooth((when - 6.7) / long) - 2 * smooth((when - 13.9) / long) + 2 * smooth((when - 18.2) / long);
          const goesTo = turned(u);
          const looks = wipe > 0.5 ? 1 : goesTo;
          // The lantern goes over to the other hand a little later, when there is room for it at the wall.
          const passed = 0.5 - 0.5 * turned(u - 0.5, 1.2);
          const [lampX, lampY] = lanternAt(passed);
          lamp.halo(pen, x + lampX, DEEP + 8 + lampY, 24, 0.38);
          figure(x, DEEP + 1, (f) => guard(f, t, isWalking ? (x / STEP) * Math.PI * 0.5 + 0.01 : 0, [reach(0), reach(1)], wipe, looks, turned(u - 0.3), passed));
          // The cell of dust: it lies on the edge until the finger comes, and falls down in the path.
          const falls = Math.max(0, u - WIPES - 1.2);
          const dustY = TOP - 1 + 14 * falls * falls;
          if (dustY < DEEP) cell(PATH[1] - 1 - Math.round(5 * falls), dustY, ramps.grey.lit, 2, 1);
        });
      },
    },
  };
};
