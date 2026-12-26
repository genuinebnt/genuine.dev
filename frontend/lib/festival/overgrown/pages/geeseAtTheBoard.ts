import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { FLOOR, grownOver } from "./grownOver";

/** Three times a minute the first line of the board says LATER, and then again SOUTH. The minute begins when it has just said the one. */
const [ROUND, BEGINS] = [20, 3.2];
/** In a round: when the flaps begin to turn to the one and to the other, and how long they do. */
const [TURNS, HOPES, LONG] = [1, 10, 1.5];
/** The board: its left edge, its top, how wide it is, and how high one of its lines. */
const BOARD = { x: 52, y: -99, wide: 122, line: 13.4 };
/** Four flights, and all of them go where geese want to go. */
const FLIGHTS = ["07:20", "07:45", "08:10", "08:30"] as const;
/** The geese: where they stand, how large they are, and how long each one's neck is. */
const GEESE = [{ x: -70, size: 0.94, neck: 0 }, { x: -26, size: 1.04, neck: 5 }, { x: 20, size: 0.96, neck: 2 }, { x: 78, size: 0.68, neck: -4 }] as const;

/** Wiki: the geese stand under the departure board and wait for their flight south. LATER, it says, and all the necks go down. */
export const geeseAtTheBoard: MakeOwnPage = (look) => {
  const { ink, wash, rim, white, plate, rod, shade, meadow, grass, trail, shine, eye, often, near, pale, behind, farTree, pick, farBird } = grownOver(look);
  const [feather, wing, wingDark, neck, bill] = [wash([188, 176, 158], 0.92, 0.74), wash([152, 138, 122], 0.95, 0.68), wash([122, 110, 100], 0.95, 0.6), wash([82, 74, 74], 0.95, 0.72), wash([232, 142, 72], 0.96, 0.82)];
  const [box, slot, paint, lit] = [wash([70, 84, 92], 0.96, 0.62), pick("#343d44", "#12171b"), pick("#f4efdf", "#a9b2b0"), pick("#f7c65a", "#ffd27c")];

  /** A line of the board: when, and where to. `flips` from 0 to 1 while its flaps turn over from `from` to `to`. */
  const row = (g: Pen, i: number, from: string, to: string, flips: number) => {
    const y = BOARD.y + 9 + BOARD.line * i;
    g.font = "700 9.4px ui-monospace, monospace";
    [g.textAlign, g.textBaseline] = ["center", "middle"];
    const cells = [...`${FLIGHTS[i]} ${to}`];
    const old = [...`${FLIGHTS[i]} ${from}`];
    for (const [k, letter] of cells.entries()) {
      if (letter === " ") continue;
      const x = BOARD.x + 11.6 + 9.9 * k;
      // One after the other they fall over, from the left to the right.
      const falls = letter === old[k] ? 0 : Math.max(0, Math.min(1, flips * 1.6 - (k - 6) * 0.14));
      const turns = falls > 0 && falls < 1;
      fill(g, slot, `M${x - 4.4} ${y - 5.8}h8.8v11.6h-8.8Z`);
      g.fillStyle = i === 0 ? lit : paint;
      at(g, x, y, 0, 1, () => {
        g.scale(1, turns ? Math.max(0.08, Math.abs(Math.cos(falls * Math.PI * 3))) : 1);
        g.fillText(falls < 0.5 ? old[k] : letter, 0, 0.5);
      });
      line(g, box, 0.7, `M${x - 4.4} ${y}h8.8`);
    }
  };

  /** A goose that looks to the right and up, its feet at 0, 0. `sinks` is how far its neck has gone down, `spreads` how far it lifts its wing to look at it. */
  const goose = (g: Pen, { longer, sinks, spreads, looks, open, beak, sways }: { longer: number; sinks: number; spreads: number; looks: number; open: number; beak: number; sways: number }) => {
    for (const x of [-4, 4]) {
      rod(g, bill, 1.7, `M${x} -9V-1.4`);
      plate(g, bill, `M${x - 1.6} -1.6L${x + 6} .4H${x - 2.6}Z`, 0.6);
    }
    plate(g, wingDark, "M-15 -14L-28 -19L-25 -13L-14 -9Z", 0.7);
    // The neck, from the breast up: straight while it reads, and bent when it has read.
    const [hx, hy] = [17 + 5 * sinks + 1.2 * sways - 17 * looks, -52 - longer + (17 + longer * 0.6) * sinks];
    const throat = `M9 -18C${16 + 2 * sinks} -26 ${7 + 12 * sinks - 6 * looks} ${hy + 18 - 5 * sinks} ${hx} ${hy + 3}`;
    line(g, rim, 9.6, throat);
    line(g, neck, 8.2, throat);
    plate(g, feather, "M-19 -14C-17 -25 -4 -29 7 -25C17 -21 19 -11 11 -7C2 -4.6 -14 -4.6 -19 -14Z", 0.9);
    fill(g, neck, "M8.6 -24.6Q14 -23 16.2 -18Q12 -19.4 5.6 -20.4Z");
    /** Its head turns round, and is never quite without breadth. */
    const way = Math.abs(1 - 2 * looks) < 0.3 ? 0.3 * (looks > 0.5 ? -1 : 1) : 1 - 2 * looks;
    at(g, hx, hy, way * (-0.42 + 0.72 * sinks), 1, () => {
      g.scale(way, 1);
      plate(g, bill, `M4.4 -3.4Q12 -3 15 .6Q10 1.4 4.6 1Z`, 0.7);
      if (beak > 0.05) plate(g, bill, `M4.4 1.2Q9 ${1.6 + 2 * beak} 12.4 ${1.8 + 3 * beak}Q8 ${3 + 2.4 * beak} 4 2.6Z`, 0.6);
      plate(g, neck, "M-6.4 1C-7 -6.6 3 -8.4 6 -3.6C7.6 0 5 4 1 4.6C-3 5 -6 4 -6.4 1Z", 0.8);
      fill(g, white, "M-3.4 .4Q-1.6 -2.4 1 -1Q2.4 1.6 1 3.8Q-2 4.6 -3.4 .4Z");
      eye(g, 2.2, -2.6, 1.3, open, [0.4, -0.6]);
    });
    // Its wing: for a moment it occurs to it that it has some.
    at(g, 5, -20, 0.95 * spreads, 1, () => {
      plate(g, wing, `M0 -2C-8 -7 -18 -5 -28 ${3 + 2 * spreads}Q-20 ${8 + 5 * spreads} -10 8C-2 7 3 3 0 -2Z`, 0.8);
      line(g, wingDark, 0.9, `M-4 1.4Q-14 .6 -23 ${4 + 2 * spreads}M-5 4.6Q-12 5 -18 ${6.4 + 3 * spreads}`);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The hall: its arches still stand, and between them birches where the trains stood.
          for (const [x, wide] of [[-300, 92], [-196, 92], [-92, 92], [12, 92], [116, 92]] as const) {
            fill(g, pale, `M${x} -4V-44C${x} -92 ${x + wide} -92 ${x + wide} -44V-4H${x + wide - 7}V-44C${x + wide - 7} -82 ${x + 7} -82 ${x + 7} -44V-4Z`);
          }
          for (const [x, high] of [[-270, 58], [-238, 44], [-164, 66], [-126, 40], [-58, 52], [176, 60], [205, 46]] as const) {
            farTree(g, x, -4, high, near);
            line(g, pale, 1, `M${x - 1.4} -10h2.4M${x - 1} -17h2.4M${x - 1.4} -24h2`);
          }
        });
        meadow(g, 14, 18);
        // Old rails under the grass.
        line(g, wash(ink.steel, 0.5, 0.5), 1.4, `M-300 ${FLOOR + 2.6}H230`);
        for (const x of [BOARD.x + 3, BOARD.x + BOARD.wide - 21]) {
          shade(g, x, 9);
          rod(g, wash(ink.steel, 0.86, 0.66), 3.4, `M${x} ${FLOOR}V${BOARD.y + 4}`);
        }
        grass(g, [[50, 13], [59, 9], [149, 12], [158, 8], [190, 10], [-104, 9], [-138, 12]], 41);
        const { x, y, wide } = BOARD;
        const deep = 6 + BOARD.line * 4;
        plate(g, box, `M${x} ${y + 3}Q${x} ${y} ${x + 3} ${y}H${x + wide - 3}Q${x + wide} ${y} ${x + wide} ${y + 3}V${y + deep - 3}Q${x + wide} ${y + deep} ${x + wide - 3} ${y + deep}H${x + 3}Q${x} ${y + deep} ${x} ${y + deep - 3}Z`, 1);
        for (const i of FLIGHTS.keys()) if (i) row(g, i, "SOUTH", "SOUTH", 0);
        // A suitcase nobody has asked for since.
        shade(g, 116, 21);
        plate(g, wash([176, 116, 78], 0.95, 0.72), `M98 ${FLOOR}V${FLOOR - 21}Q98 ${FLOOR - 24} 101 ${FLOOR - 24}H131Q134 ${FLOOR - 24} 134 ${FLOOR - 21}V${FLOOR}Z`, 0.9);
        rod(g, wash([110, 76, 60], 0.95, 0.66), 1.6, `M110 ${FLOOR - 24.6}V${FLOOR - 28}H122V${FLOOR - 24.6}`);
        for (const dx of [104, 125]) fill(g, wash([110, 76, 60], 0.95, 0.66), `M${dx} ${FLOOR - 0.6}h4v-23h-4Z`);
        fill(g, wash(ink.sage, 0.95, 0.8), `M112 ${FLOOR - 9}h9v-6h-9Z`);
      },
      moves: (g, t) => {
        // Far up somebody has not waited for it.
        behind(g, () => {
          const [x, y] = [-300 + 480 * (t / 60), -112 + 10 * Math.sin((t / 60) * Math.PI)];
          for (const [i, [dx, dy]] of ([[0, 0], [-11, -5], [-11, 5], [-22, -10], [-22, 10], [-33, 14]] as const).entries()) farBird(g, x + dx, y + dy * 0.8, 0.6, 0.5 + 0.5 * often(t, 50, i), 0.4);
        });
        const u = (t + BEGINS) % ROUND;
        const isLater = u < HOPES;
        row(g, 0, isLater ? "SOUTH" : "LATER", isLater ? "LATER" : "SOUTH", Math.max(0, Math.min(1, (u - (isLater ? TURNS : HOPES)) / LONG)));
        shine(g, BOARD.x + 61, BOARD.y + 9, 56, 0.7);
        // Moss that has come down from the top of it, and does not get in the way of the first line.
        for (const [x, long, seed] of [[BOARD.x + 3, 34, 3], [BOARD.x + 120, 42, 8]] as const) trail(g, x + 0.5 * often(t, 8, seed), BOARD.y + 0.5, long, 4.6, ((n) => () => ((n = (n * 16807) % 2147483647) - 1) / 2147483646)(seed * 97), 0.9);

        for (const [i, { x, size, neck: longer }] of GEESE.entries()) {
          const late = 0.16 * i;
          // Everybody has read it: all the heads go down. Then they go up again, one after the other.
          const sinks = smooth((u - TURNS - LONG - 0.2 - late) / 0.7) * (1 - smooth((u - HOPES - 0.7 - 0.3 * i) / 0.8));
          const isFirst = i === 1;
          const spreads = isFirst ? smooth((u - 14.6) / 0.7) * (1 - smooth((u - 18.6) / 0.8)) * (0.86 + 0.14 * often(t, 60)) : 0;
          const looks = isFirst ? momentOf(u, [14.5], 3.2, 0.4) : i === 2 ? momentOf(u, [16.4], 2, 0.4) : 0;
          shade(g, x, 19 * size);
          at(g, x, FLOOR, 0, size, () => goose(g, {
            longer, sinks, spreads, looks, sways: often(t, 7 + i, i * 2), open: blinks(t, 5 + 3.4 * i) * (1 - 0.45 * sinks),
            beak: i === 0 ? momentOf(u, [TURNS + LONG + 0.4], 0.9, 0.2) : i === 3 ? momentOf(u, [TURNS + LONG + 1.4], 0.7, 0.2) : 0,
          }));
        }
      },
    },
  };
};
