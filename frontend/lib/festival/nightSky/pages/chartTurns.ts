import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, glow, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietNight } from "./quietNight";

/** Where she stands, where the rucksack lies that she stands on with her head, and how large she is. */
const [STANDS, CUSHION, SIZE] = [-6, 28, 1.24];
/** How long each half of an arm is. */
const ARM = 7.1;
/** The five stars that are looked for, as they stand in the sky, and the same on the chart. */
const FIGURE = [[-31, -8, 2.4], [-14, 9, 2.9], [0, -4, 3.1], [15, 11, 2.5], [31, -7, 2.7]] as const;
const SKY = { x: 132, y: -72 };
/** Fifteen seconds: up, down to the chart, up again, down again, and then she turns herself round, and it is right; and back on her feet it is wrong again. */
const [ROUND, UP, TURNS, FOUND, BACK, LONG] = [15, [0.5, 3.1], 5, 6.2, 13.2, 1.3] as const;
/** So far it has gone at the beginning: she has just found it. */
const BEGINS = 7;
/** Her middle, seen from her feet, and how high it is when she stands on her head. */
const [MIDDLE, UPSIDE_DOWN] = [-29, -33.8];

/** Wiki: the star chart is upside down. She looks up, she looks at it, and then she turns herself round. */
export const chartTurns: MakeOwnPage = (look) => {
  const { light, ink, ground, star, burns, pick, tone, pale, near, behind, blue, wood, woodDark, dark, lamp } = { ...quietNight(look), tone: look.tone };
  const { skinOf, hairOf, face } = faces(look, { ink, dark, lamp });
  const own = skinOf("light");
  const hair = hairOf([128, 74, 50]);
  const [coat, coatDark, trousers] = [ink(0.94, 0.68, [32, 142, 128]), ink(0.94, 0.54, [18, 102, 98]), ink(0.8, 0.46, [98, 92, 118])];
  const [scarf, scarfDark] = [ink(0.96, 0.78, [250, 190, 66]), ink(0.96, 0.62, [214, 142, 34])];
  const boots = ink(0.86, 0.5, [142, 92, 66]);
  const [disc, discEdge, dots] = [ink(0.94, 0.8, light ? [44, 62, 126] : [52, 74, 146]), pick("#e9e4d6", "#b9b5b8"), pick("#ffffff", "#f2f0ff")];
  const red = [255, 92, 70];

  /** The round chart, 30 across, its middle at 0, 0. */
  const chart = (g: Pen) => {
    oval(g, discEdge, 0, 0, 16);
    oval(g, disc, 0, 0, 14);
    line(g, ink(0.7, 0.7, light ? [150, 170, 220] : [136, 156, 214]), 0.9, `M${FIGURE.map(([x, y]) => `${x * 0.33} ${y * 0.36}`).join("L")}`);
    for (const [x, y, size] of FIGURE) oval(g, dots, x * 0.33, y * 0.36, size * 0.6);
    for (const [x, y] of [[-6, 7.6], [5, -8.6], [-3, -9.6], [9, 6.4], [0, 10.6]] as const) oval(g, dots, x, y, 0.6);
    for (let i = 0; i < 12; i++) at(g, 0, 0, (i / 12) * TAU, 1, () => line(g, ink(0.6, 0.5, [130, 120, 130]), 0.6, "M0 -15.6V-14.4"));
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-34L-286 -60L-252 -46L-206 -88L-172 -58L-140 -66L-92 -26L-40 -12H40L92 -26L140 -18L190 -36L230 -28V0Z");
          fill(g, near, "M-206 -88L-216 -79L-209 -80.4L-204 -76L-199 -80L-192 -75.6Z");
        });
        ground(g);
        // The signpost of the pass: whichever way one wants to go.
        at(g, -56, 0, -0.03, 1, () => {
          line(g, woodDark, 3, "M0 1V-50");
          fill(g, wood, "M-1 -47H-20L-25 -43.4L-20 -39.8H-1ZM1 -37H17L22 -33.4L17 -29.8H1Z");
          line(g, woodDark, 1, "M-18 -43.4H-6M5 -33.4H14");
          fill(g, pick("#aeb6c6", "#4d566e"), "M-8 1C-8 -4 -2 -6 2 -4.6C7 -4.6 8 -1 8 1Z");
        });
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          for (const [x, wide, y, late] of [[-150, 60, -11, 0], [-250, 46, -20, 2], [110, 54, -9, 4]] as const) {
            const drift = x + 10 * often(1, late);
            fill(g, near, `M${drift - wide} ${y + 6}Q${drift - wide + 6} ${y - 2} ${drift - wide * 0.5} ${y}Q${drift - wide * 0.3} ${y - 8} ${drift} ${y - 4}Q${drift + wide * 0.3} ${y - 9} ${drift + wide * 0.5} ${y}Q${drift + wide - 4} ${y - 1} ${drift + wide} ${y + 6}Z`);
          }
        });
        const s = (t + BEGINS) % ROUND;
        const roundAt = (when: number) => smooth((when - TURNS) / LONG) * (1 - smooth((when - BACK) / LONG));
        const round = roundAt(s);
        const found = smooth((s - FOUND) / 0.4) * (1 - smooth((s - BACK + 0.3) / 0.4));
        // The figure is up there all the time.
        line(g, tone(light ? 0.34 + 0.5 * found : 0.3 + 0.5 * found, blue), 1.1 + 0.7 * found, `M${FIGURE.map(([x, y]) => `${SKY.x + x * 1.25} ${SKY.y + y}`).join("L")}`);
        for (const [x, y, size] of FIGURE) star(g, light ? [SKY.x + x * 1.25, SKY.y + y, size * (1 + 0.2 * found), "gold"] : [SKY.x + x * 1.25, SKY.y + y, size * (1 + 0.2 * found)], 0.7 + 0.3 * found, t);

        // The rucksack lies there as if it had been put there for this.
        at(g, CUSHION, 0, 0, SIZE, () => {
          fill(g, ink(0.9, 0.6, [214, 118, 66]), "M-13 .4C-15.4 -5 -13 -7.6 -8 -7.4Q0 -5 8 -7.6C14 -7.6 15.4 -4 13 .4Z");
          line(g, ink(0.9, 0.5, [166, 84, 44]), 1, "M-6 -7.4C-7 -4 -7 -2 -6.4 .2M6.4 -7.4C7.4 -4 7.4 -2 6.8 .2");
        });
        const hops = Math.sin(round * Math.PI);
        const a = Math.PI * round + 0.035 * found * often(26) - 0.12 * momentOf(s, [TURNS - 0.7], 0.5, 0.25);
        // What hangs, hangs down, wherever her head is, and a little later than she turns.
        const late = Math.PI * roundAt(s - 0.22);
        const hangs = (x: number, y: number, long: number, sways = 0) => {
          const turn = late + sways;
          const [dx, dy] = [Math.sin(turn), Math.cos(turn)];
          return `M${x} ${y}Q${x + dx * long * 0.5 + dy * 1.6 * Math.sign(x)} ${y + dy * long * 0.5} ${x + dx * long} ${y + dy * long}`;
        };
        const looksUp = momentOf(s, UP, 1.1, 0.4);
        const puzzled = momentOf(s, [1.7, 4.2], 0.8, 0.3);
        const breath = 0.4 * often(15);
        at(g, STANDS + (CUSHION - STANDS) * round, 0, 0, SIZE, () => at(g, 0, MIDDLE + (UPSIDE_DOWN - MIDDLE) * round - 7 * hops, a, 1, () => at(g, 0, -MIDDLE, 0, 1, () => {
          // Her legs look for something to stand on up there.
          for (const side of [-1, 1]) {
            const kicks = round * (0.16 + 0.12 * often(22, side)) + 0.7 * hops * (side > 0 ? 1 : -0.4);
            at(g, side * 3.8, -17, -side * kicks, 1, () => {
              line(g, trousers, 5.4, "M0 0V12");
              fill(g, boots, "M-3.2 17V10.4H3.2V17Z");
              oval(g, boots, side * 1.6, 15.5, 3.9, 2.5);
            });
          }
          fill(g, coat, "M-9 -13C-10.4 -22 -10 -30 -6 -34Q0 -36.4 6 -34C10 -30 10.4 -22 9 -13Q0 -11 -9 -13Z");
          const my = -24.6 + 2.4 * puzzled + breath;
          at(g, 0, my, Math.PI + 0.1 * puzzled, 0.86, () => chart(g));
          for (const side of [-1, 1]) {
            for (const [colour, wide] of [[coatDark, 6], [coat, 5]] as const) line(g, colour, wide, `M${side * 6.6} -31L${elbow([side * 6.6, -31], [side * 14.8, my + 2], ARM, [side, -0.3])}L${side * 14.8} ${my + 2}`);
            oval(g, own.skin, side * 13, my + 3.4, 2.8, 2.6);
          }
          // Seen from below or from above, she looks where the stars are.
          const looks = 0.75 * Math.max(looksUp, found) * Math.cos(Math.PI * round);
          // Two short bunches; upside down they lie to the sides, so that nobody takes them for arms that carry her.
          for (const side of [-1, 1]) {
            const bunch = hangs(side * 9, -46, 7.4, side * (0.3 - 1.4 * (late / Math.PI)) + 0.1 * often(19, side));
            line(g, hair, 4.4, bunch);
            line(g, scarf, 1.8, `M${side * 8.8} -47.4L${side * 10.4} -45.4`);
          }
          at(g, 0, -44.6 - breath, 0.1 * looks + 0.1 * puzzled * Math.sin(s * 5), 1, () => {
            oval(g, hair, -looks * 1.6, -1.8, 9.8, 9.6);
            face(g, own, hair, { turn: looks, down: 1.5 * (1 - Math.max(looksUp, found)) - 1.4 * looksUp + 0.9 * found, open: blinks(t, 9.6), lift: 0.8 * puzzled + 1.2 * found, smile: 0.4 + 1.4 * found - 1.2 * puzzled, r: 1.6 });
            fill(g, coatDark, "M-9.4 -3.4C-10.4 -13 10.4 -13 9.4 -3.4Q0 -7 -9.4 -3.4Z");
            line(g, coat, 1.8, "M-9.4 -3.6Q0 -7.2 9.4 -3.6");
            // The small lamp on her forehead is red, so that her eyes stay used to the dark.
            const front = 3 * looks;
            fill(g, pick("#4a4f66", "#59607c"), `M${front - 3} -10H${front + 3}V-5H${front - 3}Z`);
            oval(g, burns ? `rgb(${red})` : "#d9786c", front, -7.5, 2, 2);
          });
          line(g, scarfDark, 3, hangs(8, -34, 14, 0.12 * often(17)));
          line(g, scarf, 3, hangs(6, -34, 11, 0.12 * often(17, 1)));
          line(g, scarf, 3.6, "M-6.4 -35Q0 -32.4 6.4 -35");
          if (burns) glow(g, 0, -46, light ? 13 : 32, red, light ? 0.4 : 0.24);
        })));
      },
    },
  };
};
