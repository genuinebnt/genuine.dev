import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { blinks } from "../../small";
import { waypoints } from "../../waypoints";
import { FLOOR, arm, bent, cellPens, chance, goes, head, legs, neckOf, shoulderOf, trunk, type Build, type Figure, type Pose } from "./cells";

const [LADY, BOY, MACHINE] = [41, 18, 74] as const;
/** The board of the best over the machine: four rows of four cells, and a frame. */
const BOARD = { x: 48, y: -47, w: 50, h: 18 } as const;
const ROW = 4;
/** Three times a minute she writes herself in once more, and all of it moves up. */
const TURN = 20;
const [WRITES, WRITTEN, MOVES_UP] = [9, 10.6, 12.4] as const;
/** The seconds at which she takes a sweet out of her bag; the last one of the minute is not for her. */
const SWEETS = [3, 23, 43] as const;
const [BAG, MOUTH, OFFERED, RESTS] = [[-5, -9], [3, -18], [-12, -14], [-5, -8]] as const;

const HAIR = ["....www.......", "...wwwww......", "....www.......", "...wwwwwwww...", "..wWwwwwwwww..", ".wwwwwwwwwwww.", ".wwww....www..", ".www..........", ".www..........", ".ww..........."];
const CAP = ["...bbbbbbbb...", "..bbbbbbbbbb..", ".bbbbbbbbbbbb.", "BBBbbbbbbbbbb.", "BBBBhhh...hh..", ".hhh..........", ".hh..........."];
/** Her sign: a crown. */
const HERS = ["w.w.w", "wwwww", "wwwww"];
const ANOTHER = ["x..x", ".xx.", "x..x"];

/** The guestbook: on the board of the best the first three places have the same sign, and here she is. */
export const firstPlaceIsHers: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, boards, lampOf } = pens;
  const far = pens.far({ day: [138, 126, 156], night: [134, 128, 184] });
  const lamp = lampOf([140, 226, 255]);
  const [cardigan, skirt, stocking] = [ramp("#8f5fa8", "#8f68ae"), ramp("#6b6f8c", "#686c90"), ramp("#d9b79c", "#b99a90")];
  const [hoodie, jeans, bag] = [ramp("#e0a02e", "#d6a24c", "#a8501c"), ramp("#4c6496", "#50689c"), ramp("#a83e4c", "#a8485a")];
  const shoe = ramp("#6a463c", "#664850");
  const lady: Build = { trunk: [5.4, 5.6], leg: 3.7, arm: 4.8, legThick: 3, armThick: 3, coat: cardigan, sleeve: cardigan, trousers: stocking, shoe, hand: ramps.skin, shoulders: 4, hips: 2 };
  const boy: Build = { trunk: [4.6, 4.8], leg: 3.4, arm: 3.4, legThick: 3, armThick: 3, coat: hoodie, sleeve: hoodie, trousers: jeans, shoe: ramps.white, hand: ramps.brown, shoulders: 3.4, hips: 2 };

  const machine = (f: Figure) => {
    f.shape([[-18, -14], [-14, -17], [-9, -30], [16, -30], [16, 0], [-13, 0], [-13, -10], [-18, -12]], ramps.plum);
    f.shape([[-20, -15], [-11, -18], [-10, -15], [-19, -12]], ramps.iron);
    f.bare(() => {
      for (const [x, y] of [[-2, -20], [2, -16], [6, -20], [10, -16], [-6, -8], [-2, -12], [2, -8], [6, -12], [10, -8]] as const) f.dot(x, y, ramps.rose.mid, 2, 2);
    });
    f.box(-13, -3, 29, 3, ramps.iron);
    f.box(-6, -32, 5, 3, ramps.iron);
    f.box(8, -32, 5, 3, ramps.iron);
  };
  /** The screen, seen from the side: a bright edge that is never quiet. */
  const screen = (f: Figure, t: number) => {
    for (let k = 0; k < 11; k++) f.dot(-14 + Math.round(k * 0.42), -17 - k, chance(k, Math.floor(t * 6)) > 0.5 ? (lamp.burns ? "#d4f6ff" : "#bfe6f4") : lamp.burns ? "#7fcdf0" : "#8fc8e0", 2, 1);
  };
  const boardFrame = (f: Figure) => {
    f.box(0, 0, BOARD.w, BOARD.h, ramps.gold, true);
    f.bare(() => f.box(1, 1, BOARD.w - 2, BOARD.h - 2, { lit: "#232b44", mid: "#232b44", dark: "#232b44", line: ink.edge }));
    f.limb([[2, BOARD.h], [6, BOARD.h]], 1, ramps.gold);
  };
  /** One place on the board, `shown` of its cells from the left. Whatever is beyond the frame is not seen. */
  const place = (y: number, isHers: boolean, shown = 1) => {
    const [from, to] = [BOARD.y + 2, BOARD.y + BOARD.h - 2];
    const dots: (readonly [x: number, y: number, colour: string])[] = [];
    const sign = isHers ? HERS : ANOTHER;
    const inks: Record<string, string> = { w: ramps.rose.lit, x: ramps.leaf.lit };
    sign.forEach((row, j) => [...row].forEach((c, i) => c !== "." && dots.push([9 + i, j, inks[c]])));
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) if (i !== 1 || j !== 1) dots.push([3 + i, j, isHers ? ramps.gold.lit : ramps.grey.mid]);
    for (let i = 0; i < (isHers ? 30 : 11); i++) if (i % 4 < 3) for (let j = 0; j < 3; j++) dots.push([16 + i, j, isHers ? (j ? ramps.gold.mid : ramps.gold.lit) : ramps.grey.mid]);
    for (const [dx, dy, own] of dots) if (dx <= 3 + 44 * shown && y + dy >= from && y + dy < to) cell(BOARD.x + dx, y + dy, own);
  };

  return {
    isInside: true,
    beside: {
      view(g) {
        far.dusk(g, "M-168 -76h36v52h-36Z", [-76, -24]);
        onSheet(g, (pen) => {
          behind(pen, () => {
            // The door to the street, with glass in it, and the other machines of the hall.
            for (const [x, y, w, h] of [[-87, -41, 24, 3], [-87, -41, 3, 39], [-66, -41, 3, 39], [-84, -12, 18, 10], [-76, -38, 1, 26]] as const) cell(x, y, far.near, w, h);
            for (const x of [-124, -48, -22]) {
              cell(x, -34, far.near, 19, 32);
              cell(x - 1, -37, far.near, 21, 5);
              cell(x + 3, -29, far.pale, 13, 11);
              cell(x - 1, -16, far.pale, 21, 2);
            }
          });
          boards();
          figure(MACHINE, FLOOR, machine);
          figure(BOARD.x, BOARD.y, boardFrame);
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          for (const [i, x] of [-124, -48, -22].entries()) {
            const isTired = i === 1;
            const on = isTired ? 1 - 0.85 * goes(t, 26, 28) * (1 - goes(t, 33, 34.4)) : 1;
            const glow = far.hint([[120, 200, 226], [226, 150, 190], [160, 210, 150]][i], 0.34 * on);
            cell(x + 4, -28, glow, 11, 9);
            const at = Math.floor((t * 2 + i * 3) % 8);
            cell(x + 5 + at, -24 + (at % 3), far.near, 2, 2);
          }
          lamp.halo(pen, 60, -22, 24, 0.36, 0.9 + 0.1 * Math.sin(t * 9), true);
          figure(MACHINE, FLOOR, (f) => screen(f, t));

          // Her new row takes the fourth place, and then the whole list goes up by one.
          const pushed = Math.round(ROW * smooth((u - WRITES) / 0.6));
          const up = Math.round(ROW * smooth((u - MOVES_UP) / 0.9));
          const isNew = u > WRITES + 0.5 && u < MOVES_UP + 1;
          const first = BOARD.y + 1 + 1;
          if (u < MOVES_UP + 1) {
            for (let k = 0; k < 3; k++) place(first + k * ROW - up, true);
            if (isNew) place(first + 3 * ROW - up, true, smooth((u - WRITES - 0.5) / (WRITTEN - WRITES - 0.5)));
            place(first + 3 * ROW + pushed - up, false);
          } else for (let k = 0; k < 4; k++) place(first + k * ROW, k < 3);

          const isForBoy = t > 40 && t < 60;
          const takes = (when: number) => waypoints([[when, ...RESTS], [when + 0.7, ...BAG], [when + 1.2, ...BAG], [when + 2.2, ...(isForBoy ? OFFERED : MOUTH)], [when + 3.2, ...(isForBoy ? OFFERED : MOUTH)], [when + 4.2, ...RESTS]]);
          const when = SWEETS[Math.floor(t / TURN)];
          const [handX, handY] = takes(when)(t);
          const hasSweet = t > when + 1 && t < when + (isForBoy ? 2.8 : 2.4);
          const chews = !isForBoy && t > when + 3 && t < when + 9 && t % 0.7 < 0.35 ? 1 : 0;
          const taps = [0, 1][Number(chance(Math.floor(t * 4), 5) > 0.45)];
          figure(BOY, FLOOR, (f) => {
            const gets = isForBoy ? smooth((t - when - 1.4) / 0.8) * (1 - smooth((t - when - 3.6) / 0.6)) : 0;
            const eats = isForBoy && t > when + 3.6 && t < 58.6;
            const breath = Math.round(0.5 + 0.5 * Math.sin((t / 60) * TAU * 14));
            const pose: Pose = { hip: [0, -6], feet: [[-3, -1], [3, -1]], hands: [[-5, -7], [5 + 5 * gets, -7 - 6 * gets]] };
            legs(f, boy, pose);
            trunk(f, boy, pose);
            arm(f, boy, pose, 0, 1);
            const [nx, ny] = neckOf(boy, pose);
            head(f, nx + 1, ny + 1 - breath, ramps.brown, { hair: CAP, over: 2, inks: { b: ramps.blue.mid, B: ramps.blue.dark, h: "#2c2130" }, open: blinks(t, 14.6), mouth: ramps.brown.dark, line: ramps.blue.line });
            if (!eats) f.box(nx + 1, ny - 2 - breath, 4, 3, { lit: "#4a2028", mid: "#4a2028", dark: "#8c3a44", line: ramps.brown.dark }, true);
            else if (t % 0.7 < 0.35) f.dot(nx + 5, ny - 2 - breath, ramps.brown.lit, 2, 2);
            arm(f, boy, pose, 1, -1);
            if (gets > 0.5 && t > when + 2.8) f.box(pose.hands[1][0], pose.hands[1][1] - 2, 2, 2, ramps.gem);
          });
          figure(LADY, FLOOR, (f) => {
            const pose: Pose = { hip: [0, -7], feet: [[-2, -1], [3, -1]], hands: [[handX, handY], [14, -15 - taps]], lean: 1 };
            legs(f, lady, pose);
            f.shape([[-5, -11], [5, -11], [7, -3], [-6, -3]], skirt);
            trunk(f, lady, pose);
            f.dot(1, -15, ramps.white.lit, 1, 1);
            f.dot(1, -12, ramps.white.lit, 1, 1);
            const [nx, ny] = neckOf(lady, pose);
            head(f, nx + 1, ny, ramps.skin, { hair: HAIR, over: 3, inks: { w: ramps.white.mid, W: ramps.white.lit }, open: blinks(t, 8.2), mouth: ramps.rose.dark, line: ramps.grey.line });
            // Glasses, with the screen in them.
            f.bare(() => {
              for (const x of [nx - 2, nx + 3]) {
                for (const y of [ny - 8, ny - 4]) f.dot(x, y, ramps.gold.dark, 4, 1);
                for (const side of [x, x + 3]) f.dot(side, ny - 7, ramps.gold.dark, 1, 3);
              }
              f.dot(nx + 2, ny - 7, ramps.gold.dark);
              if (chews) f.dot(nx + 4, ny - 2, ramps.skin.lit, 2, 2);
            });
            arm(f, lady, pose, 1, 1);
            f.dot(15, -15 - taps, ramps.skin.mid, 2, 1);
            // The bag hangs at the elbow of her other arm, and goes along when that hand is at her mouth.
            const [elbowX, elbowY] = bent(shoulderOf(lady, pose, 0), pose.hands[0], lady.arm, lady.arm, 1)[1].map(Math.round);
            f.limb([[elbowX - 2, elbowY + 1], [elbowX, elbowY - 3], [elbowX + 3, elbowY + 1]], 1, bag);
            f.box(elbowX - 5, elbowY + 1, 11, 7, bag, true);
            f.dot(elbowX - 1, elbowY + 1, ramps.gold.lit, 3, 1);
            arm(f, lady, pose, 0, 1);
            if (hasSweet) f.box(handX, handY - 2, 2, 2, ramps.gem);
          });
        });
      },
    },
  };
};
