import type { MakeOwnPage } from "../../costume";
import { TAU } from "../../look";
import { blinks, momentOf } from "../../small";
import { END_OF_SHEET, FLOOR, cellPens, goes, type Figure, type Place } from "./cells";

/** Where the old version stands, in squares of five cells, and where the new one does. */
const [OLD, SQUARE, NEW] = [-26, 5, 70] as const;
/** The squares get smaller from the left to the right. */
const sizeAt = (x: number) => (x < 0 ? 5 : x < 30 ? 3 : x < 56 ? 2 : 1);
/** Three times a minute: the tips of the trunks part, the old one hops, which is the only thing it can do, the new one tries it too, and the trunks go up again. */
const TURN = 20;
const [PARTS, HOPS, TRIES, LIFTS] = [5, 9.4, 12.2, 16.4] as const;

const BODY = [".ooooo...", "ooooooOo.", "ooooooOe.", "oooooooo.", "oo..oo...", "OO..OO..."];
/** The three pictures its trunk has, as squares after the head. */
const TRUNKS: readonly (readonly Place[])[] = [[[8, 3], [8, 4], [8, 5]], [[8, 3], [9, 3], [9, 4]], [[8, 3], [9, 3], [10, 3]]];

/** The changelog: the new version of the elephant is here, with four times as many cells. The old one stands opposite. They look at each other for a long time. */
export const oldAndNewVersion: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind } = pens;
  const far = pens.far({ day: [116, 156, 130], night: [112, 146, 164] });
  const hide = ramp("#8fa3bd", "#8a9dbd");
  const inner = ramp("#e9b0ac", "#d6a0a6");
  const nail = ramps.white;

  /** It has two tones and one eye, and it moves by squares. */
  const old = (f: Figure, trunkIs: number, isBlinking: boolean) =>
    f.joined(hide, () => {
      const square = ([x, y]: Place, colour: string) => f.dot(x * SQUARE, (y - 6) * SQUARE, colour, SQUARE, SQUARE);
      BODY.forEach((row, y) => [...row].forEach((c, x) => c !== "." && square([x, y], c === "o" || (c === "e" && isBlinking) ? hide.mid : c === "O" ? hide.dark : ink.dark)));
      for (const place of TRUNKS[trunkIs]) square(place, hide.mid);
    });

  const elephant = (f: Figure, { lift, up, squash, breath, open, wag }: { lift: number; up: number; squash: number; breath: number; open: number; wag: number }) => {
    const y = Math.round(3 * squash) - up;
    const foot = up > 0 ? Math.round(up * 0.8) : 0;
    f.limb([[-19, y - 22], [-23, y - 18], [-23 + wag, y - 13]], 1, hide);
    f.dot(-24 + wag, y - 13, hide.line, 2, 3);
    const leg = (x: number, isFar: boolean) => {
      const own = isFar ? { ...hide, mid: hide.dark, lit: hide.dark } : hide;
      f.box(x, -13 + y, 8, 13 - y - foot, own);
      // A shine on every toe.
      for (const k of [0, 3, 6]) {
        f.dot(x + k, -2 - foot, nail.mid, 2, 2);
        f.dot(x + k, -2 - foot, nail.lit);
      }
    };
    leg(-9, true);
    leg(9, true);
    leg(-16, false);
    leg(3, false);
    f.ball(-2, y - 18 - breath, 18, 11.4, hide);
    const [hx, hy] = [15, y - 24 - breath];
    // Its trunk hangs in a soft curve, or goes up in one.
    const tip: Place = [29 + 9 * lift, hy + 17 - 11 * lift];
    f.limb([[hx + 7, hy + 2], [hx + 11, hy + 7 - lift], [hx + 12 + 5 * lift, hy + 11 - 4 * lift], tip], 5, hide);
    f.bare(() => {
      for (const k of [0, 1, 2]) f.dot(hx + 10 + k * lift * 3, hy + 6 + k * 3 * (1 - lift) + lift, hide.dark, 3, 1);
    });
    f.ball(hx, hy, 10.4, 10, hide);
    f.limb([[hx + 5, hy + 8], [hx + 9, hy + 10]], 2, nail);
    // The ear, with a soft inside.
    f.ball(hx - 7, hy, 6.6, 8.6, hide);
    f.bare(() => f.ball(hx - 7, hy + 1, 4, 6, inner));
    if (open > 0.5) {
      f.dot(hx + 3, hy - 3, ink.dark, 3, 4);
      f.dot(hx + 4, hy - 3, nail.lit, 2, 1);
      f.dot(hx + 5, hy - 1, hide.lit);
    } else f.dot(hx + 3, hy, ink.dark, 3, 1);
    // Eyelashes.
    for (const [dx, dy] of [[2, -5], [4, -6], [6, -5]] as const) f.dot(hx + dx, hy + dy + (open > 0.5 ? 0 : 6), ink.dark, 1, 1 + Number(open > 0.5));
    f.bare(() => f.ball(hx + 3, hy + 4, 2, 1.2, inner));
    f.dot(hx + 6, hy + 5, hide.line, 2, 1);
    f.rows(hx - 3, hy - 13, [".l.l.", "..l.."], { l: hide.line }, hide.line);
  };

  /** Written in squares: every square is there whose middle is in it. */
  const inSquares = (from: number, to: number, top: number, foot: number, isIn: (x: number, y: number) => boolean, colour: (x: number, y: number) => string) => {
    for (let x = from; x < to; ) {
      const size = sizeAt(x);
      for (let y = foot - size; y > top - size; y -= size) if (isIn(x + size / 2, y + size / 2)) cell(x, y, colour(x + size / 2, y + size / 2), Math.min(size, to - x), size);
      x += size;
    }
  };
  const hill = (x: number) => -10 - 6 * Math.sin(x * 0.035 + 1) - 2.4 * Math.sin(x * 0.09);

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            inSquares(-165, END_OF_SHEET, -24, FLOOR, (x, y) => y > hill(x), () => far.pale);
            for (const [x, r] of [[-104, 9], [-70, 7], [38, 6], [104, 7]] as const) {
              inSquares(x - 14, x + 14, -34, FLOOR, (px, py) => Math.hypot(px - x, (py + 18) * 1.1) < r || (Math.abs(px - x) < 1.6 && py > -14), () => far.near);
            }
          });
          for (let x = -160; x < END_OF_SHEET; ) {
            const size = sizeAt(x);
            const tone = Math.abs(Math.floor(x / size) * 7919) % 5;
            const share = Math.min(1, (x + 160) / 50);
            if (((x * 31) % 17) / 17 + 1 > 1 - share && share > 0.3) {
              cell(x, -3, size > 2 ? (tone < 2 ? ramps.grass.lit : ramps.grass.mid) : ramps.grass.lit, size, size > 2 ? 3 : 1);
              if (size < 3) {
                cell(x, -2, tone === 1 ? ramps.grass.dark : ramps.grass.mid, size, 1);
                cell(x, -1, tone ? ramps.grass.mid : ramps.grass.dark, size, 1);
                if (tone === 3) cell(x, -4, ramps.grass.lit, size === 1 ? 1 : 2);
              }
            }
            x += size;
          }
        });
      },
      moves(g, t) {
        onSheet(g, () => {
          const u = t % TURN;
          // The cloud goes from one side to the other, and through smaller and smaller squares.
          const at = -200 + (t / 60) * 340;
          const lobes = [[-10, 0, 6], [-2, -4, 8], [8, -1, 6.6], [14, 1, 4], [-15, 2, 4]] as const;
          inSquares(-184, END_OF_SHEET, -48, -29, (x, y) => lobes.some(([dx, dy, r]) => Math.hypot(x - at - dx, (y + 38 - dy) * 1.15) < r), (x, y) => (y + 38 > 1.5 + (x - at) * 0.05 ? far.near : far.pale));

          const jerks = (from: number) => Number(u > from) + Number(u > from + 0.7);
          const oldTrunk = u < PARTS ? 2 : u < LIFTS ? 2 - jerks(PARTS) : jerks(LIFTS + 1.1);
          const hop = u - HOPS;
          const oldUp = hop < 0 || hop > 0.8 ? 0 : hop < 0.2 || hop > 0.6 ? 1 : 2;
          figure(OLD, FLOOR - oldUp * SQUARE, (f) => old(f, oldTrunk, blinks(t, 17.4) < 0.5));

          const lift = 1 - goes(u, PARTS - 0.4, PARTS + 1.2) + goes(u, LIFTS, LIFTS + 1.8);
          const jump = Math.min(1, Math.max(0, (u - TRIES) / 0.8));
          const squash = momentOf(u, [TRIES - 0.6, TRIES + 0.8], 0.3, 0.25);
          const sways = lift > 0.95 ? 0 : Math.sin((t / 60) * TAU * 15);
          const state = { lift: lift + 0.05 * sways, up: Math.round(6 * 4 * jump * (1 - jump)), squash, breath: Math.round(0.5 + 0.5 * Math.sin((t / 60) * TAU * 12)), open: blinks(u, 3.3) * blinks(u, 11.4), wag: Math.round(1.6 * Math.sin((t / 60) * TAU * 22)) };
          figure(NEW, FLOOR, (f) => elephant(f, state), true);
        });
      },
    },
  };
};
