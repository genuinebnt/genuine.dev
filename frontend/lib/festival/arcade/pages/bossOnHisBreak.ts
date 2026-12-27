import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { blinks, momentOf } from "../../small";
import { FLOOR, arm, cellPens, neckOf, trunk, type Build, type Figure, type Place, type Pose } from "./cells";

const BOSS = 42;
/** The long bar over him: how many cells it has, how wide each is, and how many are full when the page opens. */
const [BAR_TOP, CELLS, WIDE, FULL] = [-49, 13, 4, 7] as const;
/** Three times a minute: three sips, and one cell more for each; a look at the door and one into the cup; and then he blows on the cocoa, which costs all three again. */
const TURN = 20;
const SIPS = [2.2, 5.6, 9] as const;
const [DOOR, CUP, BLOWS] = [11.4, 13.8, 15.8] as const;

const HEAD = [
  "......bbbbbbbbbbbb......",
  "....bbbbbbbbbbbbbbbb....",
  "...bllbbbbbbbbbbbbbbb...",
  "..bllbbbbbbbbbbbbbbbbb..",
  "..blBBBBbbbbbbbbBBBBbb..",
  "..bbbBBBBBbbbbBBBBBbbB..",
  "..bbbywwyBBbbBywwyBbbB..",
  "..bbbyweybbbbbywenbbbB..".replace("n", "y"),
  "...bbyyyybbbbbyyyybbB...",
  "..bbbbbbbbddddbbbbbbbB..",
  ".bbbbbbbbddddddbbbbbbBB.",
  ".bbtbbbbbbbbbbbbbbtbbBB.",
  ".bbtmmmmmmmmmmmmmmtbbBB.",
  ".bbbbbbbbbbbbbbbbbbbbBB.",
  "..BBbbbbbbbbbbbbbbbBBB..",
  "....BBBBBBBBBBBBBBBB....",
];

/** The page of one topic: the last and most terrible of them all is having his break. */
export const bossOnHisBreak: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, land, paint, turf, lampOf } = pens;
  const far = pens.far({ day: [134, 122, 156], night: [128, 124, 178] });
  const lamp = lampOf([255, 122, 104]);
  const hide = ramp("#4f86a0", "#4f86a4");
  const belly = ramp("#9cc4c6", "#86b2ba");
  const horn = ramp("#f0dfb8", "#dfcfae", "#8a5030");
  const canvas = ramps.wood;
  const cocoa = "#7a4a34";
  const build: Build = { trunk: [14, 9], leg: 4, arm: 8.4, legThick: 7, armThick: 7, coat: hide, sleeve: hide, trousers: hide, shoe: hide, hand: hide, shoulders: 15, hips: 7 };

  const chair = (f: Figure) => {
    for (const side of [-1, 1]) f.limb([[side * 20, -14], [side * 20, 0]], 2, ramps.iron);
    f.limb([[-19, -9], [18, -1]], 2, ramps.iron);
    f.limb([[19, -9], [-18, -1]], 2, ramps.iron);
    f.box(-21, -26, 43, 13, canvas, true);
    f.bare(() => {
      for (const x of [-18, -10, -2, 6, 14]) f.box(x, -25, 4, 11, ramps.white);
    });
    f.box(-19, -11, 39, 3, canvas);
  };

  const claws = (f: Figure, [x, y]: Place, side: number) => {
    for (const k of [-1, 0, 1]) f.limb([[x + k * 3, y + 2], [x + k * 3 + side, y + 5]], 1, horn);
  };
  const boss = (f: Figure, t: number, u: number) => {
    const breath = Math.round(0.5 + 0.5 * Math.sin((t / 60) * TAU * 12));
    const sip = momentOf(u, SIPS, 1.3, 0.6);
    const blow = momentOf(u, [BLOWS], 2.9, 0.5);
    const door = momentOf(u, [DOOR], 1.7, 0.4);
    const down = momentOf(u, [CUP], 1.4, 0.4);
    const cup: Place = [Math.round(-9 + 6 * sip - 2 * blow), Math.round(-15 - 7 * sip - 5 * blow)];
    const pose: Pose = { hip: [0, -9], feet: [[-9, 0], [9, 0]], hands: [[cup[0] - 1, cup[1] + 3], [17, -10 - breath]] };
    for (const side of [-1, 1]) {
      f.limb([[side * 7, -8], [side * 11, -5]], 7, hide);
      f.ball(side * 12, -3, 5.4, 3.6, hide);
      for (const k of [-3, 0, 3]) f.box(side * 12 + k - 1, -1, 2, 1, horn);
    }
    arm(f, build, pose, 1, -1);
    claws(f, pose.hands[1], 0);
    trunk(f, build, pose);
    f.bare(() => f.ball(0, -13, 8, 7.6, belly));
    f.bare(() => {
      for (const y of [-9]) f.dot(-3, y, belly.dark, 6, 1);
    });
    // Shoulders like a gate, with a spike on each.
    for (const side of [-1, 1]) {
      f.limb([[side * 15, -26 - breath], [side * 17, -31 - breath]], 2, horn);
      f.ball(side * 14, -22 - breath, 4.6, 3.8, hide);
    }
    const [nx, ny] = neckOf(build, pose);
    const [hx, hy] = [nx - Math.round(3 * door), ny + 3 - breath + Math.round(2 * down + 1 * sip)];
    for (const side of [-1, 1]) f.limb([[hx + side * 9, hy - 10], [hx + side * 15, hy - 10], [hx + side * 17, hy - 13]], 3, horn);
    const gaze = door > 0.5 ? -1 : 0;
    const shut = blinks(t, 7.3) < 0.5 || sip > 0.7;
    const face = HEAD.map((row, j) => (j === 7 && gaze ? row.replaceAll("yw", "ye").replaceAll("ey", "wy").replaceAll("ee", "ew") : shut && (j === 6 || j === 7) ? row.replace(/[ywe]/g, j === 7 ? "B" : "b") : blow > 0.4 && j === 12 ? ".bbtbbbbbbmmmmbbbbtbbBB." : blow > 0.4 && j === 13 ? ".bbbbbbbbbmmmmbbbbbbbBB." : row));
    f.rows(hx - 12, hy - 14, face, { b: hide.mid, B: hide.dark, l: hide.lit, y: "#f6d65c", w: "#fff4c2", e: ink.dark, d: hide.line, m: ink.dark, t: horn.lit });
    // The cup is as small as it can be, and he holds it with two claws.
    arm(f, build, pose, 0, 1);
    f.box(cup[0] + 2, cup[1] - 3, 3, 3, ramps.white);
    f.box(cup[0] - 2, cup[1] - 4, 5, 5, ramps.white);
    f.bare(() => {
      f.dot(cup[0] - 1, cup[1] - 4, cocoa, 3, 1);
      for (const k of [-3, 1]) f.dot(cup[0] + k, cup[1], hide.dark, 1, 3);
    });
    // Steam goes up from it; while he blows it goes away to the side.
    for (let k = 0; k < 3; k++) {
      const up = (t * 3 + k * 3) % 9;
      if (sip < 0.3) f.bare(() => f.dot(cup[0] + 1 + Math.round(Math.sin(up)) - Math.round(up * 1.2 * blow), cup[1] - 5 - Math.round(up * (1 - 0.8 * blow)), up > 6 ? ramps.grey.mid : ramps.white.lit, up > 3 && up < 7 ? 2 : 1, 1));
    }
  };

  const bar = (f: Figure, full: number) => {
    const long = CELLS * WIDE;
    f.box(-long / 2 - 1, 0, long + 2, 5, { ...ramps.iron, mid: ink.edge, lit: ramps.iron.lit, dark: ramps.iron.mid });
    for (let k = 0; k < CELLS; k++) {
      const much = Math.min(1, Math.max(0, full - k));
      const w = Math.round((WIDE - 1) * much);
      if (!w) continue;
      f.dot(-long / 2 + k * WIDE, 1, ramps.red.lit, w, 1);
      f.dot(-long / 2 + k * WIDE, 2, lamp.burns ? "#ea5a52" : ramps.red.mid, w, 1);
      f.dot(-long / 2 + k * WIDE, 3, ramps.red.dark, w, 1);
    }
  };

  const castle = () => {
    land(-112, -36, () => -20, far.near);
    for (let x = -112; x < -36; x += 6) cell(x, -23, far.near, 3, 3);
    for (const [x, w, high] of [[-118, 13, 34], [-42, 13, 30], [-90, 10, 40]] as const) {
      cell(x, -high, far.near, w, high + FLOOR);
      for (let k = 0; k < w; k += 5) cell(x + k - 1, -high - 3, far.near, 3, 3);
    }
    for (const [x, y] of [[-87, -33], [-113, -27], [-37, -23]] as const) cell(x, y, far.window([255, 206, 130], 0.4), 3, 4);
    // The gate is ajar, and somebody has left a ladder at the wall.
    cell(-74, -15, far.pale, 14, 13);
    cell(-72, -17, far.pale, 10, 2);
    cell(-74, -15, far.near, 5, 13);
    for (let k = 0; k < 24; k++) {
      cell(-58 + Math.round(k * 0.3), -3 - k, far.pale, 1);
      cell(-53 + Math.round(k * 0.3), -3 - k, far.pale, 1);
      if (k % 4 === 1) cell(-58 + Math.round(k * 0.3), -3 - k, far.pale, 6);
    }
  };

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            land(-165, 116, (x) => -7 - 5 * Math.floor(1.5 + 1.5 * Math.sin(x * 0.04 + 2)), far.pale);
            castle();
          });
          turf();
          figure(BOSS, FLOOR, chair);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          for (let k = 0; k < 4; k++) {
            const up = (t + k * 3) % 12;
            const size = up < 1 || up > 10 ? 1 : up < 4 ? 2 : 3;
            paint(-86 - up * 0.8 + Math.round(Math.sin(up * 1.3 + k)), -43 - up * 0.5, ["x".repeat(size), "x".repeat(size)], far.near);
          }
          lamp.halo(pen, BOSS, BAR_TOP + 3, 34, 0.26, 1, true);
          const full = FULL + SIPS.reduce((all, when) => all + smooth((u - when - 1.4) / 0.6), 0) - 3 * smooth((u - BLOWS - 0.3) / 2.8);
          figure(BOSS, BAR_TOP, (f) => bar(f, full));
          figure(BOSS, FLOOR, (f) => boss(f, t, u));
        });
      },
    },
  };
};
