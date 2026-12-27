import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { blinks } from "../../small";
import { mixed } from "../pixels";
import { FLOOR, arm, cellPens, goes, legs, neckOf, trunk, type Build, type Figure, type Place, type Pose } from "./cells";

/** The three places on the bench, the next one first, and how high its seat is. */
const SEATS = [68, 46, 24] as const;
const SEAT = -9;
/** Every twenty seconds one falls, and all of them move up. */
const TURN = 20;
/** Where one is when nobody sees it: at the right it has gone into the level, at the left it comes back. */
const [OUT, BACK] = [128, -122];
/** The seconds of one turn: the small one falls, the next one gets down, stretches and goes; the others move up; the wet one comes and sits down. */
const [JUMPS, DOWN, WALKS, MOVES_UP, COMES, SITS] = [4, 6, 8.6, 11, 10.2, 17] as const;
/** The gap in the level, and how high its ground is. */
const [GAP, LEVEL] = [[-64, -53], -15] as const;
const POST = 95;
/** The board at the lamp, seen from the foot of its post: a heart for everybody who is there. One goes out when somebody has fallen, and comes on again when they are dry. */
const [BOARD, BOARD_TOP] = [-45, -46] as const;
const [GOES_OUT, COMES_ON] = [JUMPS + 1.5, 18.9] as const;
const HEART = [".hr.rr.", "hhrrrrd", "hrrrrrd", ".rrrrd.", "..rrd..", "...d..."];

const HEAD = [
  ".d............d..",
  ".dd..........dd..",
  ".dfd........dfd..",
  ".fpff......ffpf..",
  ".fppffffffffppf..",
  ".ffllfffffffffff.",
  "ffllffffffffffff.",
  "ffffffffffffffffF",
  "fffffeifffffeifFF",
  "fffffeefffffeefFF",
  "wwfffeefffffeefFw",
  "wwwwfffffffffwwww",
  ".wwwwwwwnnwwwwww.",
  "...wwwwwnnwwww...",
  ".....wwwwwww.....",
];
/** Its eyes when they are shut, and how the first one looks: very serious. */
const SHUT = ["fffffffffffffffFF", "ffffffffffffffFFF", "wwffeeeffffeeefFw"];
const SERIOUS = ["fffeefffffffffeeF", "fffffeefffffeefFF", "fffffeefffffeefFF", "wwfffeefffffeefFw"];

type State = { x: number; y: number; stands: number; step: number; reach: number; wet: number; tied: number; ties: number; swing: number; eyes: number; ears: number };

/** The page of the series: the spare lives sit on a bench and wait their turn, three foxes exactly alike, and a heart for each of them on the board. Far away one falls into the gap, a heart goes out, and the next one goes. */
export const spareLives: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, figure, cell, onSheet, behind, land, turf, lampOf } = pens;
  const far = pens.far({ day: [110, 140, 180], night: [120, 140, 190] });
  const lamp = lampOf([255, 200, 120]);
  const socks = pens.ramp("#5a3a34", "#4a3440");
  /** Wet fur is darker, and dries through three tones. */
  const furs = [0, 0.14, 0.28].map((wet) => ({ lit: mixed(ink.fur, ink.furDark, wet * 2), mid: mixed(ink.fur, ink.furDark, wet * 3), dark: mixed(ink.furDark, "#5a3020", wet), line: ramps.fur.line }));
  const builds = furs.map((fur): Build => ({ trunk: [5.4, 6.4], leg: 4.5, arm: 4.6, legThick: 3, armThick: 3, coat: fur, sleeve: fur, trousers: fur, shoe: socks, hand: socks, shoulders: 4.4, hips: 2.6 }));

  const scarf = (f: Figure, [x, y]: Place, sway: number) => {
    f.limb([[x + 4, y + 3], [x + 5 + sway, y + 9]], 3, ramps.scarf);
    f.box(x - 6, y - 1, 13, 4, ramps.scarf, true);
    f.box(x + 3, y, 4, 4, ramps.scarf, true);
  };
  const fox = (f: Figure, { stands, step, reach, wet, tied, ties, swing, eyes, ears }: State) => {
    const build = builds[Math.ceil(wet * 2)];
    const fur = build.coat;
    const lift = Math.abs(Math.sin(step));
    const hip: Place = [0, SEAT + 1 + stands * 1.4 - (step ? lift : 0)];
    const foot = (i: 0 | 1): Place => {
      const side = i ? 3 : -3;
      const phase = step + (i ? Math.PI : 0);
      const walked: Place = step ? [side * 0.5 + 5 * Math.cos(phase), -1 - 3 * Math.max(0, Math.sin(phase))] : [side, -1];
      const hung: Place = [side + (i ? swing : -swing), -3 - Math.abs(swing) * 0.4];
      return [hung[0] + (walked[0] - hung[0]) * stands, hung[1] + (walked[1] - hung[1]) * stands];
    };
    const [, y] = hip;
    const hand = (i: 0 | 1): Place => {
      const side = i ? 1 : -1;
      const rest: Place = [side * 3.4, y - 2];
      const swung: Place = [side * 6 - (step ? 4 * Math.cos(step + (i ? Math.PI : 0)) : 0), y - 2];
      const at = tied > 0.5 ? [0, 1].map((k) => rest[k] + (swung[k] - rest[k]) * stands) : [side * 5, y - 3 - 9 * ties];
      return [at[0] + (side * 9.8 - at[0]) * reach, at[1] + (y - 16.6 - at[1]) * reach];
    };
    const pose: Pose = { hip, feet: [foot(0), foot(1)], hands: [hand(0), hand(1)], lean: step ? 1 : 0 };
    const [nx, ny] = neckOf(build, pose);
    // The tail hangs behind the bench, and is carried behind when it walks.
    const wag = Math.round(Math.sin(step) * 1.4);
    f.joined(fur, () => f.limb([[-3, y - 2], [-7 - 2 * stands, y - 1 - stands], [-10 - 3 * stands, y - 3 - 4 * stands + wag]], 5, fur));
    f.bare(() => f.ball(-10 - 3 * stands, y - 3 - 4 * stands + wag, 2, 2, ramps.white));
    legs(f, build, pose, [-1, -1]);
    trunk(f, build, pose);
    f.bare(() => f.ball(pose.lean! + 0.5, y - 5, 3, 4.4, ramps.white));
    for (const i of [0, 1] as const) arm(f, build, pose, i, reach > 0.4 ? (i ? 1 : -1) : undefined);
    if (tied > 0.5) scarf(f, [nx, ny], step ? wag - 3 : 0);
    const nod = Math.round(ears);
    const face = HEAD.map((row, j) => (eyes < 0.5 ? SHUT[j - 8] : tied > 0.5 ? SERIOUS[j - 7] : undefined) ?? row);
    f.rows(nx - 8, ny - 14 + nod, face, { f: fur.mid, F: fur.dark, l: wet > 0 ? fur.mid : fur.lit, w: ramps.white.mid, d: socks.mid, p: ramps.rose.mid, e: ink.dark, i: ramps.white.lit, n: ink.dark });
    if (tied <= 0.5) {
      // Folded as neatly as in a shop, until it is their turn.
      const [wide, up] = [Math.round(2 * ties), y - 7 - Math.round(6 * ties)];
      f.box(-3 - 2 * wide, up, 7 + 3 * wide, 6 - wide, ramps.scarf);
      if (ties < 0.5) for (const [dy, colour] of [[2, ramps.scarf.dark], [3, ramps.scarf.lit]] as const) f.dot(-3 - 2 * wide, up + dy, colour, 6 + 4 * wide);
    }
    if (wet > 0) for (const [k, dx] of [-8, -4, 5, 9].entries()) f.dot(dx, ny - 6 + ((k * 5 + wet * 90) % 18), ink.water, 1, 2);
  };

  const post = (f: Figure) => {
    f.box(0, -46, 2, 46, ramps.iron);
    f.limb([[0, -46], [-7, -46]], 2, ramps.iron);
    f.box(-10, -43, 6, 7, { ...ramps.gold, mid: lamp.glass(ramps.stone.mid, "#ffd98a"), lit: lamp.glass(ramps.stone.lit, "#fff0bc"), dark: lamp.glass(ramps.stone.dark, "#f0b45c") });
    f.box(-11, -45, 8, 2, ramps.iron);
    f.limb([[-11, -46], [BOARD, -46]], 2, ramps.iron);
    f.box(BOARD, BOARD_TOP, 29, 9, ramps.wood);
    f.dot(BOARD + 1, BOARD_TOP + 1, ramps.wood.line, 27, 7);
  };
  /** One of the three hearts, and how much it is there. */
  const heart = (i: number, on: number) => {
    const as = (colour: string) => mixed(look.light ? "#6d4a4c" : "#40324a", colour, on);
    figure(POST + BOARD + 2 + i * 9, FLOOR + BOARD_TOP + 1, (f) => f.bare(() => f.rows(0, 0, HEART, { h: as("#ffa896"), r: as("#e4504c"), d: as("#b83850") })));
  };
  const bench = () => {
    for (const x of [16, 46, 75]) figure(x, FLOOR, (f) => f.box(0, SEAT + 2, 3, -SEAT - 2, ramps.wood));
    figure(12, FLOOR, (f) => f.box(0, SEAT, 70, 3, ramps.wood));
  };

  /** Where each of the three is in this turn, `u` seconds after it began: the first goes, the second and the third move up, and the first one's place at the end is taken by the one that fell. */
  const stateOf = (i: number, u: number): State => {
    const still: State = { x: SEATS[Math.min(i, 2)], y: 0, stands: 0, step: 0, reach: 0, wet: 0, tied: i ? 0 : 1, ties: 0, swing: 0, eyes: blinks(u, 3 + i * 1.7), ears: 0 };
    const hop = (from: number) => Math.sin(Math.PI * smooth((u - from) / 0.7));
    if (i === 0) {
      const walks = smooth((u - WALKS) / 0.5);
      return { ...still, x: still.x + goes(u, DOWN, DOWN + 0.7, 0, 3) + Math.max(0, u - WALKS) * 13, y: -1 * hop(DOWN), stands: smooth((u - DOWN) / 0.7), reach: smooth((u - DOWN - 0.8) / 0.4) * (1 - smooth((u - WALKS + 0.4) / 0.4)), step: walks && (u - WALKS) * 7 };
    }
    if (i === 3) {
      const arrives = SEATS[2] - 4;
      const at = BACK + Math.max(0, u - COMES) * ((arrives - BACK) / (SITS - COMES));
      const sits = smooth((u - SITS) / 0.8);
      return { ...still, x: u < SITS ? at : arrives + 4 * sits, y: -6 * hop(SITS), stands: 1 - sits, step: u < SITS ? (u - COMES) * 8 + 0.01 : 0, wet: 1 - smooth((u - 18.8) / 1), tied: 0, ears: Math.round(1 - smooth((u - 18.8) / 1)) };
    }
    const from = MOVES_UP + (i - 1) * 0.9;
    return { ...still, x: SEATS[i] + goes(u, from, from + 1.2, 0, SEATS[i - 1] - SEATS[i]), y: -Math.abs(Math.sin(Math.PI * 2 * Math.min(1, Math.max(0, (u - from) / 1.2)))), tied: i === 1 && u > 15 ? 1 : 0, ties: i === 1 ? smooth((u - 14.2) / 0.8) : 0, swing: i === 1 ? 1.4 * Math.sin(u * 2) : 0 };
  };

  const small = (x: number, y: number, isUp: boolean) => {
    const fur = far.hint([232, 140, 80], 0.72);
    cell(x, y - 5, fur, 1, 1);
    cell(x + 3, y - 5, fur, 1, 1);
    cell(x, y - 4, fur, 4, 2);
    cell(x + 1, y - 2, fur, 2, 1);
    cell(x - 1, y - 3, fur, 1, 1);
    if (isUp) cell(x - 1, y - 1, fur, 5, 1);
    else for (const dx of [0, 2]) cell(x + dx, y - 1, fur, 1, 1);
  };

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            land(-165, 116, (x) => (x > 0 ? -20 - 4 * Math.floor(3 * Math.sin(x * 0.03)) : -9), far.pale);
            land(-150, GAP[0], () => LEVEL, far.near, FLOOR);
            land(GAP[1], -20, () => LEVEL, far.near, FLOOR);
            for (const x of [-92, -85, -40]) cell(x, LEVEL - 13, far.near, 6, 5);
            cell(-30, LEVEL - 14, far.near, 1, 14);
            for (const [dy, w] of [[0, 3], [1, 6], [2, 6], [3, 3]] as const) cell(-29, LEVEL - 14 + dy, far.near, w);
          });
          turf();
          figure(POST, FLOOR, post);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          lamp.halo(pen, POST - 7, -41, 22, 0.34);
          lamp.falls(pen, [POST - 11, POST - 3], FLOOR - 36);
          const left = u > TURN - 5 ? u - TURN : u;
          const air = Math.max(0, left - JUMPS);
          if (air < 1.7) small(Math.min(GAP[1] - 5, GAP[0] - 3 + (left - JUMPS) * 8.6), LEVEL - 13 * air + 13 * air * air, Math.floor(u * 6) % 2 > 0);
          for (const i of [0, 1, 2]) heart(i, i < 2 ? 1 : 1 - goes(u, GOES_OUT, GOES_OUT + 0.5) + goes(u, COMES_ON, COMES_ON + 0.5));
          bench();
          for (const i of [2, 1, 0, 3]) {
            const state = stateOf(i, u);
            if (state.x < BACK + 1 || state.x > OUT) continue;
            figure(state.x, FLOOR + state.y, (f) => fox(f, state));
          }
        });
      },
    },
  };
};
