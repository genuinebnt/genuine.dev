import type { MakeOwnPage } from "../../costume";
import { smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { waypoints } from "../../waypoints";
import { outThere } from "./outThere";
import { robotOf } from "./robot";

/** Where the robot stands, and its hand with all the strings in it: as it is, and as far as it can reach. */
const [ROBOT, HAND, REACHES] = [70, [42, -42], [25, -46]] as const;
/** Everything on the breakfast table, and where it floats, seen from the hand that holds it. All of it wants to go up. */
const THINGS = { slipper: [-40, -26], egg: [-20, -43], book: [2, -29], cup: [29, -41] } as const;
type Thing = keyof typeof THINGS;
/** There is one more string, and nothing on it. */
const EMPTY = [47, -30] as const;
/** The spoon has no string. It comes quite near, and at the end of every twenty seconds the hand shuts a moment too late. Then it is off, over to the window and round again; a page opens when it has just got away. */
const SPOON = waypoints([[0, -5, -37], [1.6, -28, -42], [6, -62, -72], [9.4, -92, -66], [12, -106, -46], [15, -66, -34], [17.6, -24, -34], [19.2, 9, -41], [19.5, 10, -41], [20, -5, -37]]);
const ROUND = 20;

/** Graph: breakfast, where nothing has weight. Whatever is not on a string is off. The robot has them all in its one hand, like a bunch of balloons, all but the one it has been asked for. */
export const allOnAString: MakeOwnPage = (look) => {
  const kit = outThere(look);
  const { light, tone, pick, wash, rim, shell, shellDark, steel, deck, pane, stars, pale, near, behind, TAU, ...ink } = kit;
  const { rail, robot } = robotOf(kit);
  const [metal, twine] = [pick("#c4cede", "#aab6cd"), pick("#4d5673", "#b4c0dc")];

  /** Each floats round 0, 0, and its string is tied under it, so far down. */
  const things: Record<Thing, { draw: (g: Pen) => void; tied: number }> = {
    slipper: {
      tied: 6.4,
      draw: (g) => {
        // Dark inside, a woollen edge round the opening, checks on the toe, and a sole of felt.
        fill(g, pick("#7a3a36", "#4c2a2c"), "M-.6 -8.6Q9 -9.4 14 -4.4Q6 1.4 -.6 -8.6Z");
        fill(g, wash(ink.coral, 0.96, 0.8), "M-14.6 3.4C-15.6 -3.4 -9.4 -5.6 -4.6 -8.6Q-2 -10 -.6 -8.8Q4.4 -1 14 -4.8Q15.8 -1 14.6 3.4Z");
        line(g, wash(ink.sand, 0.9, 0.9), 0.9, "M-13.4 -1.4Q-8 1 -6 3M-10.4 -4.4Q-4.6 -1.6 -1.4 3M-10.6 3Q-9.6 -1 -4.6 -6.4M-4.6 3Q-3.4 -1.4 -1 -4.6");
        line(g, pick("#fff3df", "#e4d8c6"), 3, "M-1.4 -8.8Q4 -1.2 14 -4.8");
        fill(g, pick("#8a6a58", "#77604f"), "M-15.4 2.6H15.2Q16 6.4 12.4 6.4H-12.4Q-16 6.4 -15.4 2.6Z");
      },
    },
    egg: {
      tied: 10.4,
      draw: (g) => {
        fill(g, pick("#f3dcc0", "#d9c3aa"), "M0 -10.4C5 -10.4 7.6 -4 7.4 0C7 4.6 -7 4.6 -7.4 0C-7.6 -4 -5 -10.4 0 -10.4Z");
        oval(g, pick("#fbeedd", "#e8d6c1"), -2.4, -5, 1.6, 2.6, 0.3);
        fill(g, wash(ink.teal, 0.84, 0.72), "M-8 -.6Q0 2.4 8 -.6C8 4.6 5 6.6 1.8 7L2.4 8.4Q5.4 9 5.4 10.4H-5.4Q-5.4 9 -2.4 8.4L-1.8 7C-5 6.6 -8 4.6 -8 -.6Z");
      },
    },
    book: {
      tied: 8,
      draw: (g) => {
        fill(g, wash(ink.violet, 0.9, 0.7), "M-15 -5.4L0 -3L15 -5.4V6.4L0 8.6L-15 6.4Z");
        fill(g, pick("#fffdf6", "#e6e2da"), "M-14 -6.4Q-6 -8.8 0 -4.4Q6 -8.8 14 -6.4V4.8Q6 3 0 7Q-6 3 -14 4.8Z");
        line(g, pick("#b9c1d2", "#a9b0c0"), 0.7, "M0 -4.4V7M-11 -3.4Q-6.4 -4.4 -3 -2M-11 -.6Q-6.4 -1.6 -3 .8M3 -2Q6.4 -4.4 11 -3.4M3 .8Q6.4 -1.6 11 -.6");
      },
    },
    cup: {
      tied: 7.4,
      draw: (g) => {
        line(g, wash(ink.blue, 0.9, 0.72), 2, "M6.4 -3.4C13 -5 13 4 6 3");
        fill(g, wash(ink.blue, 0.78, 0.66), "M-7.4 -7H7.4L6.4 5.4Q6 7.4 4 7.4H-4Q-6 7.4 -6.4 5.4Z");
        oval(g, wash(ink.blue, 1, 0.44), 0, -7, 7.4, 1.9);
        // What is in it comes out as a ball, and stays there.
        oval(g, pick("#8a5a44", "#94664f"), -1, -11.4, 3.4, 3.2);
        oval(g, pick("#b98a72", "#c39a82"), -2.2, -12.6, 1);
      },
    },
  };
  const spoon = (g: Pen) => {
    line(g, rim, 3, "M0 -2V11");
    line(g, metal, 1.8, "M0 -2V11");
    oval(g, rim, 0, -7.4, 5, 6.8);
    oval(g, metal, 0, -7.4, 4.2, 6);
    oval(g, pick("#eef2f9", "#d3dcec"), -0.9, -8.4, 1.8, 3.2);
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          line(g, near, 5, "M-172 -80H-84Q-72 -80 -72 -68V-36Q-72 -24 -84 -24H-172Q-184 -24 -184 -36V-68Q-184 -80 -172 -80Z");
        });
        deck(g);
        rail(g);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % ROUND;
        behind(g, () => pane(g, "M-172 -78H-84Q-74 -78 -74 -68V-36Q-74 -26 -84 -26H-172Q-182 -26 -182 -36V-68Q-182 -78 -172 -78Z", () => {
          stars(g, [-182, -78], [-74, -26], 26, 9);
          // The long wings of the station. They turn a little, after the light.
          const high = 11 + 4 * often(1);
          at(g, -128, -51, -0.12, 1, () => {
            for (const side of [-1, 1]) for (let i = 0; i < 4; i++) fill(g, near, `M${side * (15 + i * 12.5)} ${-high}h${side * 11}v${2 * high}h${side * -11}Z`);
            line(g, pale, 0.9, `M-66 0H66M-66 ${-high / 2}H-14M-66 ${high / 2}H-14M66 ${-high / 2}H14M66 ${high / 2}H14`);
            line(g, near, 2, "M-66 0H66");
            fill(g, near, "M-8 -9Q-8 -12 -5 -12H5Q8 -12 8 -9V9Q8 12 5 12H-5Q-8 12 -8 9ZM-3 -12V-19H3V-12Z");
          });
        }));

        /** How far the hand is stretched, and how far shut, so many seconds ago. What hangs on the strings comes a little later than the hand. */
        const stretches = (ago: number) => { const at0 = (s - ago + ROUND) % ROUND; return at0 > 10 ? smooth((at0 - 16.4) / 2.6) : 1 - smooth((at0 - 1.6) / 1.6); };
        const handAt = (ago: number): Place => { const [x, y] = mix(HAND, REACHES, stretches(ago)); return [x, y + 0.8 * often(12)]; };
        const hand = handAt(0);
        const snaps = momentOf(s, [19.42], 0.3, 0.1) + (s < 0.6 ? 1 - smooth((s - 0.1) / 0.4) : 0);
        const [sx, sy] = SPOON(s);
        const isGone = smooth((s - 2.4) / 1.4) * (1 - smooth((s - 14) / 1.4));

        for (const [i, thing] of (Object.keys(THINGS) as Thing[]).entries()) {
          const [dx, dy] = THINGS[thing];
          const [hx, hy] = handAt(0.55);
          // They nod, and the ones that are neighbours nod against each other.
          const [px, py] = [hx + dx + 2.2 * often(8, i * Math.PI) + 1.4 * often(3, i), hy + dy + 1.6 * often(7, i * 1.9)];
          const turn = dx * 0.006 + 0.1 * often(5, i * 1.4);
          const { draw, tied } = things[thing];
          const [tx, ty] = [px - tied * Math.sin(turn), py + tied * Math.cos(turn)];
          line(g, twine, 1.3, `M${hand}Q${(hand[0] + tx) / 2 + 0.07 * dx} ${(hand[1] + ty) / 2 + 1.4} ${tx} ${ty}`);
          at(g, px, py, turn, 1, () => draw(g));
        }
        // The one that is left over still has its loop.
        const [ex, ey] = [handAt(0.55)[0] + EMPTY[0] + 2 * often(6, 2), handAt(0.55)[1] + EMPTY[1] + 1.4 * often(9)];
        line(g, twine, 1.3, `M${hand}Q${(hand[0] + ex) / 2 + 5} ${(hand[1] + ey) / 2 + 3} ${ex} ${ey}q-5.4 -3.4 -3.4 -7.6t6.4 .2q1.6 4.6 -3 7.4`);

        at(g, sx, sy, -0.5 + (t / 60) * TAU * 6 + 0.3 * often(9), 1, () => spoon(g));
        const far = Math.hypot(sx - ROBOT, sy + 31);
        robot(g, ROBOT - 8 * stretches(0.2), {
          to: hand,
          gaze: [(sx - ROBOT) / far, (1.5 * (sy + 31)) / far],
          open: blinks(t, 4.4),
          lids: 0.4 * isGone,
          shuts: Math.max(1 - stretches(0), snaps),
          bendsTo: [-0.6, -1],
          // On its small screen there is what it has been asked for.
          shows: () => at(g, -0.6, 0, Math.PI / 2, 0.7, () => {
            g.globalAlpha = 0.55 + 0.45 * Math.max(0, often(30)) ** 0.5;
            line(g, "#bff3ee", 2, "M0 -1V11");
            oval(g, "#bff3ee", 0, -6, 4.4, 6);
            g.globalAlpha = 1;
          }),
        });
        line(g, twine, 1.2, `M${hand[0] - 1} ${hand[1] + 1}q-3 5 -1 9M${hand[0] + 1} ${hand[1] + 1}q1 6 3 8M${hand[0]} ${hand[1] + 1}q-1 5 0 11`);
      },
    },
  };
};
