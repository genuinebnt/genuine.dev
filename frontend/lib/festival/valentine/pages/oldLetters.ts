import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { mix } from "../../paint";
import { at, fill, line } from "../../pen";
import type { Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietPark } from "./quietPark";
import { smallTown } from "./smallTown";

const [CHAIR, BOX, LAMP] = [6, 52, -28];
/** Seconds of every twenty: from the first to the second one she reads, and in between there is a line that makes her laugh. The rest of the time the letter is where it belongs. */
const [READS, KEEPS, LAUGHS] = [7.6, 16.4, 12];
/** The window to the garden, and there the house for birds, from the middle of its roof. */
const PANE = { x: 96, y: -82, wide: 54, high: 52 };
const NEST = { x: PANE.x + 19, y: PANE.y + 21 };
/** Two birds have found it and each other. One waits on the roof; the other one flies off, and comes back with a straw. */
const FLIES = { off: 16, back: 33, takes: 2.6 };
/** How long each half of an arm is. */
const ARM = 10.3;

/** Wiki: what one looks up. A shoe box with a ribbon, and one of the old letters is read again. It is still a good one. */
export const oldLetters: MakeOwnPage = (look) => {
  const { light } = look;
  const kit = quietPark(look);
  const { ground, shine, glass, ink, pick, edge, woodDark } = kit;
  const { skinOf, face } = faces(look, kit);
  const { pale, near, hint, dusk, behind, bareTree } = smallTown(look);
  const her = skinOf("dark");
  const [chair, chairDark] = [ink(0.88, 0.6, [66, 146, 116]), ink(0.92, 0.52, [40, 114, 90])];
  const [dress, dressDark] = [ink(0.88, 0.66, [150, 88, 140]), ink(0.9, 0.56, [122, 64, 114])];
  const [paper, paperDark] = [pick("#fff3da", "#ead9b8"), ink(0.6, 0.6, [196, 166, 128])];
  const [ribbon, box, boxDark] = [ink(0.96, 0.78, [212, 40, 66]), ink(0.8, 0.6, [206, 172, 136]), ink(0.84, 0.5, [180, 142, 106])];
  const slipper = ink(0.88, 0.62, [222, 150, 116]);

  /** A wing chair from the side, 62 high. */
  const wingChair = (g: Pen) => {
    line(g, woodDark, 2.6, "M-15 -5L-18 0M10 -5L11 0");
    fill(g, chairDark, "M-20 -8L-24 -50C-25 -60 -17 -64 -9 -61C-4 -59 -5 -50 -5 -42V-8Z");
    fill(g, chair, "M-19 -30C-21 -42 -22 -54 -15 -57C-7 -59 -4 -50 -5 -40C-6 -34 -10 -30 -19 -30Z");
    fill(g, chair, "M-15 -21H14Q17 -21 17 -18V-7H-15Z");
  };
  /** Its near side, with the arm rest. */
  const armRest = (g: Pen) => {
    fill(g, chairDark, "M-19 -4V-24C-19 -30 -14 -30 -10 -29H7C13 -29 13 -23 9.6 -22.6L9 -4Z");
    line(g, chair, 0.9, "M-15 -8V-22Q-15 -25 -12 -25H4");
  };
  /** Behind the chair, a lamp to read by: the one light. */
  const readingLamp = (g: Pen) => {
    line(g, pick("#8f7a6c", "#6f6260"), 1.6, "M0 0V-52");
    fill(g, pick("#8f7a6c", "#6f6260"), "M-7 1Q-6 -2.4 0 -2.4Q6 -2.4 7 1Z");
    fill(g, glass("#f6e0bc", "#ffdca0"), "M-6 -68H6L11.4 -51H-11.4Z");
    line(g, pick("#dcb98c", "#e0b478"), 1.2, "M-11.4 -51H11.4M-6 -68H6");
  };
  /** The box on a stool, full of letters. Its lid leans there, and the ribbon that was round it lies beside it. */
  const shoeBox = (g: Pen) => {
    line(g, woodDark, 2, "M-11 -17L-13 1M11 -17L13 1");
    fill(g, ink(0.8, 0.6, [150, 106, 78]), "M-17 -19.4H17V-16.6H-17Z");
    for (const [x, h, lean] of [[-9, 8, -0.14], [-5, 6.4, -0.05], [-1, 8.8, 0.06], [3, 7, 0.12]] as const) at(g, x, -28, lean, 1, () => {
      fill(g, paper, `M-3.6 0V${-h}H3.6V0Z`);
      line(g, paperDark, 0.5, `M-3.6 0V${-h}H3.6V0`);
    });
    fill(g, box, "M-14 -31H8V-19.4H-14Z");
    at(g, 14, -19.4, 0.24, 1, () => fill(g, boxDark, "M-1.6 -15H1.6V0H-1.6Z"));
    line(g, ribbon, 1, "M-10 -19.6C-14 -24 -19 -21 -15.4 -19.2C-19 -17 -20.6 -14 -19 -9M-15.4 -19.2C-16 -15 -14.6 -12 -15.4 -7");
  };
  /** She sits, and one foot goes up and down. */
  const lap = (g: Pen, rocks: number) => {
    for (const [x, up] of [[13, 0], [19, 0.6 + rocks]] as const) {
      line(g, x > 14 ? her.skin : her.shade, 3.6, `M${x - 0.6} -11L${x + 0.4 + up * 0.5} ${-3.4 - up}`);
      at(g, x + up * 0.5, -up, up * -0.08, 1, () => fill(g, slipper, "M-2.6 1V-3Q-.4 -5.2 1.8 -3.4Q6.4 -3 6.8 1Z"));
    }
    fill(g, dress, "M-9 -27C2 -30 15 -29.4 20 -26C24 -23 23.4 -16 22.6 -9Q16 -7 10.6 -9L9 -18H-9Z");
  };
  const hair = ink(0.56, 0.74, light ? [150, 146, 158] : [206, 202, 210]);
  const curls = (g: Pen, all: readonly (readonly [number, number, number])[]) => { for (const [x, y, r] of all) oval(g, hair, x, y, r); };
  const head = (g: Pen, turn: number, down: number, open: number, laughs: number, happy: number) => {
    at(g, -turn * 1.9, 0, 0, 1, () => curls(g, [[-7.4, 2, 3.8], [-8.4, -3, 4.2], [-6, -7.6, 4.6], [-1.4, -9.8, 4.8], [4, -8.8, 4.4], [7.6, -5, 3.6]]));
    face(g, her, hair, { turn, down, open, lids: 0.42, smile: 0.9 + 0.7 * laughs + 0.5 * happy, lift: 0.7 * laughs + 0.8 * happy });
    at(g, -turn * 1.9, 0, 0, 1, () => curls(g, [[-6.8, -4.6, 3], [-3.6, -7.6, 3.4], [1, -8.2, 3.2], [5.2, -6.6, 2.8]]));
  };
  /** The letter from behind. It has been folded and opened very often. */
  const letter = (g: Pen) => {
    const sheet = "M-7 -8.4L6.6 -8.8L7.2 8.2L-6.6 8.8Z";
    fill(g, paper, sheet);
    line(g, edge, 0.5, sheet);
    line(g, paperDark, 0.5, "M-6.8 -2.6L6.8 -3M-6.6 3L7 2.6");
  };
  const feathers = hint(light ? [112, 106, 140] : [146, 150, 206], light ? 0.5 : 0.42);
  /** A small bird that looks to the right, 8 long, its feet at 0, 0. `flaps` is how high its wing is while it flies. */
  const bird = (g: Pen, flaps: number, straw: boolean) => {
    fill(g, feathers, "M-4.6 -1.4L-1.6 -3.4C-1 -5.6 1 -6.6 2.8 -5.6L4.8 -4.6L3.4 -3.8C3 -1.4 1 -.2 -1 -.6L-4 -.4Z");
    if (flaps) fill(g, feathers, `M-1.4 -3.4Q-3 ${-3 - 5 * flaps} -.4 ${-3 - 6 * flaps}Q1.4 ${-3 - 3 * flaps} 1.6 -3Z`);
    if (straw) line(g, hint([214, 164, 84], 0.8), 0.7, "M1.8 -6.6L7.4 -3");
  };
  const birds = (g: Pen, t: number) => {
    const { off, back, takes } = FLIES;
    // Whoever waits gets down from the roof and up again, and looks round.
    const hops = momentOf(t, [6, 24.4, 41, 52], 0.24, 0.16);
    const looksBack = momentOf(t, [9, 27, 47], 4, 0.01) > 0.5;
    g.save();
    g.clip(new Path2D(`M${PANE.x + 1} ${PANE.y + 1}h${PANE.wide - 2}v${PANE.high - 2}h${2 - PANE.wide}Z`));
    at(g, NEST.x + 3.4, NEST.y + 3.4 - 2.2 * hops, 0, 1, () => { g.scale(looksBack ? -1 : 1, 1); bird(g, 0, false); });
    const away = smooth((t - off) / takes) * (1 - smooth((t - back) / takes));
    const inside = smooth((t - back - takes - 1.4) / 0.5) * (1 - smooth((t - 50) / 0.5));
    if (away < 1) at(g, NEST.x - 5 - 26 * away + 5 * inside, NEST.y + 5.4 - 22 * Math.sin(away * 1.4) + 5 * inside, 0, 1 - 0.7 * inside, () => {
      g.globalAlpha = 1 - inside;
      g.scale(t > back - 1 && t < 50 ? 1 : -1, 1);
      bird(g, away > 0 ? 0.5 + 0.5 * Math.sin(t * TAU * 5) : 0, t > back - 1 && inside < 1);
      g.globalAlpha = 1;
    });
    g.restore();
  };
  /** A hand that lies flat, or holds an edge. */
  const hand = (g: Pen, x: number, y: number, turn: number, flat: number) => at(g, x, y, turn, 1, () => {
    oval(g, her.skin, 0, 0, 2.4 + 0.8 * flat, 2.2);
    for (const [i, dy] of [-1.3, 0, 1.3].entries()) line(g, her.skin, 1.3, `M1 ${dy}H${2.6 + flat * (2.4 - 0.5 * Math.abs(i - 1))}`);
    line(g, her.shade, 0.45, `M2 -.65H${2.8 + 1.6 * flat}M2 .65H${2.8 + 1.6 * flat}`);
  });

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          const { x, y, wide, high } = PANE;
          fill(g, pale, `M${x} ${y}h${wide}v${high}h${-wide}Z`);
          dusk(g, `M${x} ${y}h${wide}v${high}h${-wide}Z`, [y, y + high]);
          g.save();
          g.clip(new Path2D(`M${x} ${y}h${wide}v${high}h${-wide}Z`));
          fill(g, near, `M${x} ${y + high}V${y + high - 8}Q${x + 20} ${y + high - 13} ${x + wide} ${y + high - 7}V${y + high}Z`);
          at(g, 0, y + high - 8, 0, 1, () => bareTree(g, x + 35, 44, 5));
          // A house for birds hangs in it.
          at(g, NEST.x, NEST.y, 0, 1, () => {
            fill(g, near, "M-8 6.6L0 0L8 6.6H6V16.4H-6V6.6Z");
            oval(g, pale, 0, 10, 2.2);
            line(g, near, 0.8, "M0 0V-7Q8 -10 14 -2");
          });
          g.restore();
          line(g, near, 2.4, `M${x} ${y}h${wide}v${high}h${-wide}ZM${x + wide / 2} ${y}v${high}M${x} ${y + 18}h${wide}`);
          line(g, near, 3.4, `M${x - 4} ${y + high + 2}h${wide + 8}`);
        });
        ground(g);
        shine(g, LAMP, -57, 38, 1.4);
        at(g, LAMP, 0, 0, 1, () => readingLamp(g));
        at(g, CHAIR, 0, 0, 1, () => wingChair(g));
        at(g, BOX, 0, 0, 1, () => shoeBox(g));
      },
      moves: (g, t) => {
        const since = t % 20;
        const often = (times: number) => Math.sin((t / 60) * TAU * times);
        birds(g, t);
        const reads = smooth((since - READS) / 1.6) * (1 - smooth((since - KEEPS) / 1.6));
        const keeps = 1 - reads;
        const laughs = momentOf(since, [LAUGHS], 2.2, 0.4) * (0.8 + 0.2 * Math.cos((since - LAUGHS) * TAU * 2.4));
        const breathes = 0.5 + 0.5 * often(12);
        at(g, CHAIR, 0, 0, 1, () => {
          fill(g, dressDark, `M-9 -20C-11.6 -30 -9 -39 -3 -40.8Q3 -41.8 6.4 -38C${10.4 + 0.5 * breathes} -32 9.4 -26 8 -20Z`);
          line(g, her.shade, 5, "M1 -38V-42");
          lap(g, 0.8 + 0.8 * often(18) * (0.4 + 0.6 * reads));
          armRest(g);
          const [x, y] = mix([-0.4, -27.2 - 0.5 * breathes], [19, -35.4 + 0.4 * often(15) - 0.6 * laughs], reads);
          const lean = -0.1 + 0.42 * reads;
          const arm = (shoulder: Place, bends: Place, wrist: Place) => {
            for (const [colour, wide] of [[dressDark, 5.6], [dress, 4.7]] as const) line(g, colour, wide, `M${shoulder}L${elbow(shoulder, wrist, ARM, bends)}L${wrist}`);
          };
          at(g, 1.6 + 0.8 * reads, -49.4 - 0.4 * breathes + 0.8 * laughs, 0.17 * keeps + 0.05 * reads + 0.03 * often(3) * keeps, 1, () => head(g, 0.3 + 0.5 * reads, 0.9 * keeps + 2 * reads, reads > 0.4 ? blinks(t, 10) : 0, laughs, keeps));
          // The far hand holds the far edge, and has it before the letter is away from her; on her heart both lie flat, one over the other.
          const holds = smooth(reads / 0.35);
          const [fx, fy] = mix([x + 0.6, y - 1.4], [x + 6.4, y + 3.4], holds);
          const [nx, ny] = mix([x + 0.2, y + 2.8], [x - 5.6, y + 5.6], reads);
          // Its elbow is at her side while the letter is on her heart, and hangs down while she reads; it never comes up to her face.
          const far = () => arm([6.9, -36.2], [0.3 + 0.7 * keeps, 1 - 0.4 * keeps], [fx + 2.6 * (1 - holds), fy + 0.6 * (1 - holds)]);
          if (reads > 0.35) far();
          at(g, x, y, lean, 1, () => letter(g));
          if (reads <= 0.35) far();
          hand(g, fx, fy, Math.PI + 0.34 * keeps - 0.4 * reads, keeps);
          arm([-7 + reads, -35.8], [-0.6, 1], [nx - 2.6 * keeps, ny + 0.6]);
          hand(g, nx, ny, -0.22 * keeps - 0.4 * reads, keeps);
        });
      },
    },
  };
};
