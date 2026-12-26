import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { seabed } from "./seabed";

type Shell = "round" | "spire" | "knobs";
/** The houses in their line, each a size larger: where its door is, how high it is, and of which kind. The last one was not here yesterday. */
const HOUSES: readonly (readonly [door: number, high: number, kind: Shell])[] = [[17, 14, "round"], [52, 19, "knobs"], [94, 25, "round"], [139, 33, "knobs"], [195, 48, "spire"]];
/** What was once washed clean by the sea. */
const SAND = [214, 186, 140] as const;
/** The whole line is a little larger than it is written down here, with its right end where it is. */
const LARGER = { by: 1.12, end: 212 };
/** Between two houses, where one has nothing on. The first four of them are lived in, each by somebody of its size. */
const HALF_WAY = [30, 68, 113, 163] as const;
/** Seconds of every twenty: the largest feels a draught, everybody moves back, and somebody gives the sign to move up again. */
const [DRAUGHT, BACK, SIGN, OUT] = [5.4, 7.6, 16, 17.4];
/** Where each one is: at 0 in its own house, at 1 half way, and at 2 in the next one. */
const MOVES = waypoints([[-1, 1, 0], [1, 1, 0], [2.6, 2, 0], [BACK + 0.6, 2, 0], [BACK + 1.7, 1, 0], [BACK + 2.4, 1, 0], [BACK + 3.8, 0, 0], [OUT + 0.6, 0, 0], [19, 1, 0], [21, 1, 0]]);
/** Whoever has moved backs into the house: then nothing is to be seen of it but its face and its claws. */
const bareAt = (s: number) => Math.max(1 - smooth((s - 2.1) / 0.8), smooth((s - BACK) / 0.6) * (1 - smooth((s - BACK - 3.3) / 0.8)), smooth((s - OUT) / 0.6));

/** Series: a new shell has come ashore, and so the whole line moves up by one, all at the same moment. For a few seconds nobody has anything on. */
export const everybodyMovesUp: MakeOwnPage = (look) => {
  const { wash, rim, soft, outlined, ball, sea, bed, pebbles, breath, shine, glass, pale, near, behind, blade, starfish, dark, white, ...ink } = seabed(look);
  const [crab, crabDark, bare, bareDark] = [wash(ink.coral, 0.94, 0.8), wash([186, 74, 76], 0.94, 0.7), wash([246, 192, 166], 0.94, 0.8), wash([214, 138, 118], 0.94, 0.72)];
  const COLOURS = [SAND, ink.water, ink.pink, SAND, ink.violet];
  const inside = glass(wash(ink.line, 0.66, 0.24), "#ffd58c");

  /** A shell, 20 high, with its door at 0 and its point to the left. */
  const shell = (g: Pen, kind: Shell, which: number, thin: number) => {
    const [own, shade] = [wash(COLOURS[which], 0.5, 0.62), wash(COLOURS[which], 0.8, 0.46)];
    if (kind === "round") {
      outlined(g, own, "M4 -.4C-4 1 -15 0 -16.4 -8.4C-17 -16 -10 -20.4 -3.6 -20C4.6 -19.4 9 -13 8 -6C7.4 -2.6 6.4 -.8 4 -.4Z", thin);
      line(g, shade, 1.5, "M-1 -17.4C-8 -18.6 -13.4 -14.4 -13 -8.6C-12.6 -4 -8.6 -2.6 -5.6 -3.8M-6 -13.6C-9.4 -13 -10.4 -9.6 -8.6 -7.6C-7 -6 -4.6 -7 -4.6 -9");
      line(g, soft, 0.7 * thin, "M-14.6 -13.4L-11.4 -12M-9 -19L-7.4 -16.4M-15 -4.6L-12 -5.4M-9 -.8L-8.4 -3.2");
    } else if (kind === "knobs") {
      outlined(g, own, "M4 -.4C-3 1.2 -13 .6 -14 -6L-16.4 -8.4L-14 -10.4L-14.6 -13.4L-11.4 -13.8L-11.6 -17L-8 -16.8L-7.6 -20.4Q-5 -20.6 -4 -18L-1 -19.4L.6 -16.6L4 -17L4.6 -13.6C8 -12 8.8 -8 8 -5.4C7.4 -2.4 6.2 -.8 4 -.4Z", thin);
      line(g, shade, 1.5, "M-12.6 -9.4C-8 -9.6 -3 -11.4 1.6 -14M-10.4 -13.4C-8 -13.6 -5.4 -14.8 -3 -16.6M-12.6 -4.6C-8 -4.4 -5 -5 -2.4 -6.6");
    } else {
      outlined(g, own, "M4 -.4C-2 1 -9.6 .6 -11 -3.4C-11.8 -6 -11 -7.4 -10 -8C-11.2 -10 -10.4 -12 -9 -12.6C-9.8 -14.4 -9 -16 -7.6 -16.4C-7.8 -18 -7 -19.6 -5.6 -20.4C-4.4 -19.6 -3.4 -18.6 -3 -17.4C-1 -17.2 .4 -16 .6 -14.2C3.4 -13.6 5 -12 5 -10C7.6 -9 8.6 -7 8 -4.8C7.4 -2.2 6.2 -.8 4 -.4Z", thin);
      line(g, shade, 1, "M-10 -8Q-3 -7.4 5 -10M-9 -12.6Q-4 -12 .6 -14.2M-7.6 -16.4Q-5 -16 -3 -17.4");
      line(g, soft, 0.7 * thin, "M-8 -6.4Q-7.6 -3 -6 -1M-3 -6.6Q-3 -3.4 -2.4 -.8M-6.8 -11.4L-6.6 -8.8M-2 -11.8L-1.4 -8.8M2 -12L2.8 -10M-5.6 -15L-5.4 -13.4M-2 -15.4L-1.6 -13.8");
    }
    // The door, and from dusk on the lamp of whoever has the largest house.
    const isNew = which === HOUSES.length - 1;
    at(g, 4.2, -6.6, 0.24, 1, () => {
      ball(g, white, 0, 0, 4.4, 6.6, 0, thin);
      oval(g, isNew ? inside : wash(ink.line, 0.66, 0.24), 0.2, 0.2, 3.3, 5.4);
    });
  };
  /** A crab, seen from the side, its feet at 0 and 13 high to the tips of its eyes. `tail` is what is usually in a shell, `step` moves its feet, `up` its claw, and `sees` is where it looks. */
  const hermit = (g: Pen, { tail, step, up, sees, open, thin }: Record<"tail" | "step" | "up" | "sees" | "open" | "thin", number>) => {
    if (tail > 0.04) at(g, -3, -5.4, 0.05 * Math.sin(step * 0.5), 1, () => {
      g.scale(tail, 0.6 + 0.4 * tail);
      outlined(g, bare, "M1 -3.4C-4 -7 -10.6 -6.4 -12.6 -1.8C-13.8 1.4 -12 4.2 -9.4 4C-7.6 3.8 -7 2 -8 1.2C-6.4 .4 -5.6 1.4 -4.4 2.4C-2.6 3.6 0 3.4 1.6 2.6Z", thin);
      line(g, bareDark, 0.8, "M-3 -5.2Q-4.6 -2 -3.4 2.4M-7 -5.8Q-7.4 -3 -5.6 0M-11 -4Q-9.6 -1.6 -8.4 -.4");
      outlined(g, crab, "M-9 4Q-8.4 6 -6.4 5.4Q-6 3.4 -7.8 2.4Z", thin);
    });
    for (const [x, late] of [[-1.4, 0], [1.6, 2], [4.4, 4]] as const) {
      const [dx, dy] = [1.5 * Math.sin(step + late), Math.max(0, 1.2 * Math.cos(step + late))];
      line(g, rim, 1.2 + 1.5 * thin, `M${x} -3.6L${x + 2.2 + dx * 0.4} ${-4.6 - dy}L${x + 2.6 + dx} ${-0.4 - dy}`);
      line(g, crabDark, 1.2, `M${x} -3.6L${x + 2.2 + dx * 0.4} ${-4.6 - dy}L${x + 2.6 + dx} ${-0.4 - dy}`);
    }
    outlined(g, crab, "M-3.4 -4C-4 -8.4 -.4 -9.4 3 -8.8C6 -8.2 7 -5.4 5.6 -3.4C3 -2 -1.4 -2 -3.4 -4Z", thin);
    line(g, crabDark, 0.8, "M-1.2 -7.8Q-.2 -5.4 -1 -3.4");
    // Two eyes on their stalks: they turn to wherever something happens.
    for (const x of [2.2, 5]) {
      line(g, rim, 0.9 + 1.4 * thin, `M${x} -8.4L${x + sees * 0.7} -11.4`);
      line(g, crab, 0.9, `M${x} -8.4L${x + sees * 0.7} -11.4`);
      oval(g, rim, x + sees * 0.7, -12, 1.35 + 0.8 * thin);
      oval(g, "#ffffff", x + sees * 0.7, -12, 1.35);
      eyes(g, [[x + sees * 1.2, -11.9]], 0.8, open, dark);
    }
    line(g, crabDark, 0.4, `M5.6 -8Q9 -10 ${11 + sees * 0.4} -13.4M5.8 -7.6Q10 -8.6 13 -10.4`);
    const claw = (x: number, y: number, turn: number, s: number) => at(g, x, y, turn, s, () => {
      outlined(g, crab, "M-1 1.4C-.4 -1.4 2.4 -2.6 5 -2.2C7.4 -1.8 8.6 -.8 9.4 .2L5.4 .4L9 1.6C7.8 3.4 4.4 4 2 3.4C.4 3 -.8 2.4 -1 1.4Z", thin / s);
    });
    claw(3.4, -3.6, 0.36, 0.62);
    claw(4.6, -5 - 1.6 * up, 0.14 - 1.35 * up, 0.94);
  };

  const larger = (g: Pen, draw: () => void) => at(g, LARGER.end * (1 - LARGER.by), 0, 0, LARGER.by, draw);

  return {
    hasNoSky: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          sea(g, [[-178, 26], [-52, 16], [92, 30]]);
          // The harbour wall, with the steps that nobody uses down here, and a ring for ropes.
          fill(g, pale, "M-330 0V-66H-166V-60H-156V-50H-144V-40H-132V-30H-120V-20H-108V-10H-96V0Z");
          line(g, near, 1, "M-330 -50H-156M-330 -34H-136M-330 -18H-112M-270 -66V-50M-232 -66V-50M-192 -66V-50M-252 -50V-34M-210 -50V-34M-172 -50V-34M-232 -34V-18M-190 -34V-18M-150 -34V-18M-210 -18V-2M-170 -18V-2M-134 -18V-2");
          fill(g, near, "M-330 -66H-162V-70H-330Z");
          line(g, near, 1.8, "M-184 -44a4.6 4.6 0 1 0 .1 0");
        });
        bed(g, 4);
        pebbles(g, 118, 0.6, 60, 3);
        starfish(g, -42, -1.6, 3.4, ink.sand, 0.3);
        larger(g, () => {
          shine(g, HOUSES[4][0] + 8, -14, 46);
          HOUSES.forEach(([door, high, kind], i) => at(g, door - 4.2 * (high / 20), 0.4, 0, high / 20, () => shell(g, kind, i, 19 / high)));
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => {
          for (const [x, y, high, late] of [[-196, -70, 15, 0], [-189, -70, 21, 0.5], [-181, -70, 13, 1.2], [-142, -40, 13, 0.8], [-137, -30, 9, 1.4], [-104, -10, 12, 2], [-90, 0, 20, 2.4], [-83, 0, 14, 3]] as const) blade(g, near, x, y, high, 4 + 4 * often(6, late), 3.4);
        });
        const [where] = MOVES(s);
        const bareNow = bareAt(s);
        const gives = momentOf(s, [SIGN], 1, 0.3);
        const shivers = momentOf(s, [DRAUGHT], 1.7, 0.3);
        // There is a hole in its roof.
        const [door, high] = HOUSES[4];
        larger(g, () => breath(g, t, door - 7.4 * (high / 20), -high - 1, 34, { count: 3, rounds: 15, r: 1.3, much: smooth((s - 2.9) / 0.8) * (1 - smooth((s - BACK - 0.4) / 0.6)) }));
        larger(g, () => HALF_WAY.forEach((half, i) => {
          const [from, to] = [HOUSES[i][0], HOUSES[i + 1][0]];
          const x = where < 1 ? from + (half - from) * where : half + (to - half) * (where - 1);
          const size = (HOUSES[i][1] / 20) * 1.08;
          const largest = i === HALF_WAY.length - 1;
          // Half way each of them looks at the one behind, whether that one is looking.
          const caught = Math.max(momentOf(s, [18.8], 3, 0.4), 1 - smooth((s - 0.9) / 0.4), momentOf(s, [BACK + 1.6], 0.8, 0.3));
          const looks = bareNow > 0.5 ? 1 - 1.9 * caught * (0.5 + 0.5 * often(30, i * 1.7)) : 0.7 * often(5 + i, i * 2);
          at(g, x - 1.4 * size + (largest ? 0.5 * shivers * often(480) : 0), 0.6, 0, size, () => hermit(g, {
            tail: bareNow, step: where * 26 + i, up: i === 1 ? gives * (0.86 + 0.14 * often(90)) : 0,
            sees: i === 1 || !gives ? looks : -1 * gives + looks * (1 - gives), open: Math.min(blinks(t, 4.4 + i * 1.3), 1 - 0.95 * (largest ? shivers : 0)), thin: 0.86 / size,
          }));
        }));
      },
    },
  };
};
