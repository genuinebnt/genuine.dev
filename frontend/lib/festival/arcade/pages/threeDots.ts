import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { FLOOR, cellPens, goes, type Figure } from "./cells";

/** Where the old tortoise lies, and the small one who asked stands. */
const [TORTOISE, DUCKLING] = [54, -4] as const;
/** The box in which appears what she says. */
const [BOX, BOX_TOP, BOX_WIDE, BOX_HIGH] = [8, -47, 44, 13] as const;
/** The first of the three dots, and how far they are apart. */
const [DOT, APART] = [8, 12] as const;
/** The page opens with three dots. Then her eyes shut, the box is empty, she opens them, and says a dot, and a dot, and a dot. */
const TURN = 20;
const [SHUTS, EMPTIES, OPENS] = [3.4, 4.8, 7.4] as const;
const SAYS = [7.9, 12.2, 16.5] as const;

const HEAD = [
  "....sssssss....",
  "..ssllssssssss.",
  ".ssllssssswwww.",
  ".sssswwwwswwwws",
  "sssswooooosooos",
  "ssssooggwoooggo",
  "Sssssoggeosogeo",
  "Ssssssooossssoo",
  "SSsssssssssssss",
  ".SSsssssssmmmm.",
  "..SSSsssssssss.",
  "....SSSSsss....",
];
const EYES_SHUT = ["ssssooggooooggo", "Sssssoeeeosoeeo"];

/** The page of the wiki: ask the old tortoise, everybody says, she knows it. What she says is a dot, and a dot, and a dot. */
export const threeDots: MakeOwnPage = (look) => {
  const pens = cellPens(look);
  const { ink, ramps, ramp, figure, cell, onSheet, behind, land, turf, lampOf } = pens;
  const far = pens.far({ day: [120, 146, 150], night: [120, 146, 180] });
  const lamp = lampOf([255, 226, 170]);
  const [skin, shell, rim] = [ramp("#9dbb76", "#7fa27a"), ramp("#a8703f", "#96694f"), ramp("#d8ab62", "#c09a68")];
  const down = ramp("#f4cf5a", "#ecc968", "#a8501c");
  const beak = ramp("#ee8f3c", "#e08a48");
  const paper = { lit: "#fffdf4", mid: lamp.burns ? "#fff0c8" : "#fbf6ea", dark: lamp.burns ? "#e8cf9c" : "#e4dcd2", line: ink.edge };

  const tortoise = (f: Figure, eyes: number, nod: number, breath: number) => {
    const y = -breath;
    f.shape([[-22, -5], [-27, -2], [-20, -2]], skin);
    for (const x of [-13, 10]) {
      f.limb([[x, -5], [x + 1, -2]], 6, skin);
      f.box(x - 2, -2, 7, 2, skin);
    }
    f.limb([[14, -9], [20, -12], [22, -15 + nod]], 7, skin);
    f.ball(-2, -6 + y, 19, 19, shell, -5);
    f.bare(() => {
      for (const [x, top, w] of [[-14, -14, 7], [-6, -21, 9], [-5, -13, 9], [6, -14, 6]] as const) {
        f.dot(x + 1, top + y, shell.lit, w - 2, 1);
        for (const dx of [0, w - 1]) f.dot(x + dx, top + 1 + y, shell.dark, 1, 4);
        f.dot(x + 1, top + 5 + y, shell.dark, w - 2, 1);
      }
    });
    f.box(-22, -7 + y, 40, 3, rim, true);
    const face = eyes > 0.5 ? HEAD : HEAD.map((row, j) => EYES_SHUT[j - 5] ?? row);
    f.rows(16, -27 + nod, face, { s: skin.mid, l: skin.lit, S: skin.dark, w: ramps.white.lit, o: ramps.gold.dark, g: paper.lit, e: ink.dark, m: skin.line });
  };

  /** `bends` is how far it leans forward: it wants to know. */
  const duckling = (f: Figure, bends: number, isBlinking: boolean, sits: number) => {
    const y = Math.round(3 * sits);
    if (sits < 0.6) for (const x of [-3, 1]) f.box(x, -4, 2, 4, beak);
    for (const x of [-3, 1]) f.box(x, -1, 4, 1, beak);
    f.joined(down, () => {
      f.ball(0, -7 + y, 6.4, 5.4, down, -1);
      f.shape([[-10, -13 + y], [-3, -10 + y], [-3, -5 + y]], down);
    });
    f.ball(-1.5, -7 + y, 3.4, 2.6, { ...down, mid: down.dark, lit: down.mid });
    const [hx, hy] = [2 + Math.round(4 * bends), -15 + y + Math.round(2 * bends)];
    f.ball(hx + 0.5, hy, 5.4, 5.4, down);
    f.limb([[hx - 1, hy - 6], [hx + 1, hy - 8]], 1, down);
    f.box(hx + 5, hy, 4, 2, beak);
    if (isBlinking) return f.dot(hx + 1, hy, ink.dark, 3, 1);
    f.dot(hx + 1, hy - 2, ink.dark, 2, 3);
    f.dot(hx + 2, hy - 2, paper.lit);
  };

  const box = (f: Figure) =>
    f.joined(paper, () => {
      f.box(0, 0, BOX_WIDE, BOX_HIGH, paper, true);
      f.shape([[24, BOX_HIGH - 1], [31, BOX_HIGH - 1], [31, BOX_HIGH + 4]], { ...paper, lit: paper.dark });
    });

  /** A house far away: its front, its roof in steps, and a chimney. */
  const house = (x: number, w: number, high: number) => {
    cell(x, FLOOR - high, far.near, w, high);
    for (let k = 0; k < 5; k++) cell(x - 3 + k * 2, FLOOR - high - 1 - k, far.near, w + 6 - k * 4);
    cell(x + w - 3, FLOOR - high - 8, far.near, 3, 6);
    cell(x + 3, FLOOR - high + 4, far.window([255, 206, 130], 0.42), 3, 4);
  };

  return {
    beside: {
      view(g) {
        onSheet(g, (pen) => {
          behind(pen, () => {
            land(-165, 116, (x) => -12 - 5 * Math.floor(2 * Math.sin(x * 0.031 + 1.2)), far.pale);
            house(-96, 18, 13);
            house(-58, 14, 10);
            house(86, 16, 12);
            // The well, with a roof on two posts.
            cell(-36, FLOOR - 5, far.near, 11, 5);
            for (const x of [-35, -27]) cell(x, FLOOR - 13, far.near, 1, 8);
            for (let k = 0; k < 3; k++) cell(-38 + k * 2, FLOOR - 13 - k, far.near, 15 - k * 4);
          });
          turf();
        });
      },
      moves(g, t) {
        onSheet(g, (pen: Pen) => {
          const u = t % TURN;
          for (const [chimney, first] of [[-80, 0], [100, 3]] as const)
            for (let k = 0; k < 3; k++) {
              const up = (t + first + k * 4) % 12;
              const size = up < 1 || up > 10 ? 1 : up < 4 ? 2 : 3;
              cell(chimney - up * 0.7 + Math.round(Math.sin(up * 1.3)), FLOOR - 21 - up * 1.6, far.near, size, size);
            }
          lamp.halo(pen, BOX + BOX_WIDE / 2, BOX_TOP + BOX_HIGH / 2, 32, 0.3, 1, true);
          figure(BOX, BOX_TOP, box);
          SAYS.forEach((when, k) => {
            const there = u < SHUTS ? 1 : u < when ? 1 - smooth((u - EMPTIES - k * 0.35) / 0.6) : smooth((u - when) / 0.5);
            const size = Math.round(4 * there);
            if (size) cell(BOX + DOT + k * APART + 2 - size / 2, BOX_TOP + 6 - size / 2, size > 2 ? ink.dark : ramps.grey.dark, size, size);
          });
          const eyes = 1 - smooth((u - SHUTS) / 0.4) + smooth((u - OPENS) / 0.4);
          const says = SAYS.reduce((all, when) => all + smooth((u - when) / 0.2) * (1 - smooth((u - when - 0.4) / 0.3)), 0);
          const nod = Math.round(2 * smooth((u - SHUTS) / 0.8) * (1 - smooth((u - OPENS) / 0.6)) + says);
          figure(TORTOISE, FLOOR, (f) => tortoise(f, eyes, nod, Math.round(0.5 + 0.5 * Math.sin((t / 60) * TAU * 12))), true);
          // It leans further forward with every dot, and back when there are none.
          const bends = u < EMPTIES ? 1 : u < OPENS ? 1 - smooth((u - EMPTIES - 1) / 0.8) : SAYS.reduce((all, when) => all + smooth((u - when) / 0.6) / 3, 0);
          const sits = goes(t, 46.2, 46.9) * (1 - goes(t, 57.6, 58.4));
          figure(DUCKLING + Math.round(2 * bends), FLOOR, (f) => duckling(f, bends, Math.abs((u % 5) - 2.5) < 0.12, sits));
        });
      },
    },
  };
};
