import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";

/** The middle of the box, how large it is, and how flat it looks from where one stands. */
const [BOX, HIGH, WIDE, FLAT] = [44, -39, 40, 0.46];
/** The front edge of the low table, and where the candle stands on it. */
const [TABLE, CANDLE, FOOT] = [-13, 98, -27];
/** One look after another round the box, from the one in front; the empty one is at the right, where the arm comes over the edge. */
const SWEETS = ["coin", "seed", "none", "peanut", "melon", "kumquat", "coconut", "lotus"] as const;
type Sweet = Exclude<(typeof SWEETS)[number], "none">;
const ROUND = 20;
/** A place in the box, `turn` eighths round from the front and `far` from the middle. */
const inBox = (turn: number, far: number): Place => [BOX + Math.sin((turn / 8) * TAU) * far, HIGH + Math.cos((turn / 8) * TAU) * far * FLAT];

/** Where the child's chin lies on the edge of the box, and how far its head has gone over to the side. */
const [CHIN, LIES]: [Place, number] = [[43, -63], -1.12];
/** The middle of the television behind, and the colours that one number of the gala after another throws on it. */
const TV = -112;
const NUMBERS: readonly Rgb[] = [[236, 192, 116], [232, 128, 116], [126, 170, 214], [214, 138, 182]];

/** Topics: the box of sweets with its eight kinds, for a sweet year. Seven are still full. The good ones are gone, and whoever wanted to stay up until midnight lies there with a sticky mouth, one hand where they were. */
export const theGoodOnes: MakeOwnPage = (look) => {
  const { court, pick, dye, red, gold, burns, shed } = quietCourt(look);
  const { skins, head, arm } = people(pick);
  const { pale, near, hint, behind } = farAway(look, { day: [134, 110, 90], night: [190, 170, 156] });
  const [floor, side] = [pick("#8f322f", "#6e2a2a"), pick("#b03b36", "#96342f")];
  const [wood, woodDark] = [pick("#a9744a", "#7d5a49"), pick("#875836", "#644739")];

  const sweets: Record<Sweet, (g: Pen, i: number) => void> = {
    coin: (g) => {
      oval(g, pick("#c98f2c", "#b58239"), 0, 0.5, 3.4, 2.3);
      oval(g, pick("#f3c64e", "#e4b551"), 0, 0, 3.4, 2.2);
      oval(g, pick("#d9a033", "#c9923e"), 0, 0, 1.6, 1);
    },
    peanut: (g, i) => at(g, 0, 0, i * 1.3, 1, () => line(g, pick("#dcab6e", "#c79a66"), 3, "M-1.6 0 h.1 M1.4 .2 h.1 M-1 0 h2")),
    melon: (g, i) => at(g, 0, 0, i * 0.8, 1, () => line(g, pick("#dcefcf", "#c4d6b8"), 2.6, "M-2.4 0 H2.4")),
    kumquat: (g) => {
      oval(g, pick("#ef8a2e", "#dc8038"), 0, 0, 2.6, 2.4);
      line(g, pick("#4f9a52", "#4f9158"), 1.2, "M0 -2.2 l1.4 -.8");
    },
    seed: (g, i) => at(g, 0, 0, i * 2.1, 1, () => fill(g, i % 2 ? pick("#e0574a", "#cf5046") : pick("#f2dccb", "#dcc6b4"), "M-2.4 0 Q0 -2.2 2.4 0 Q0 1.6 -2.4 0 Z")),
    coconut: (g, i) => at(g, 0, 0, i * 1.7, 1, () => line(g, i % 2 ? pick("#f6b7c0", "#dea3ad") : pick("#fffdf8", "#e8e2d8"), 1.9, "M-2.6 .4 Q0 -1.2 2.6 .2")),
    lotus: (g) => oval(g, pick("#f7ead0", "#e2d3b6"), 0, 0, 2.2, 2),
  };
  const q = seeded(8);
  const heaps = SWEETS.flatMap((sweet, k) => (sweet === "none" ? [] : Array.from({ length: 9 }, (_, i) => ({ sweet, i, spot: inBox(k + ((i % 3) - 1) * (0.2 + 0.05 * Math.floor(i / 3)) + (q() - 0.5) * 0.08, 19 + Math.floor(i / 3) * 7.6 + q() * 1.5) }))))
    .sort((a, b) => a.spot[1] - b.spot[1]);

  const box = (g: Pen) => {
    fill(g, side, `M${BOX - WIDE} ${HIGH} V${HIGH + 7} A${WIDE} ${WIDE * FLAT} 0 0 0 ${BOX + WIDE} ${HIGH + 7} V${HIGH} Z`);
    line(g, dye(gold), 1.1, `M${BOX - WIDE} ${HIGH + 6.6} A${WIDE} ${WIDE * FLAT} 0 0 0 ${BOX + WIDE} ${HIGH + 6.6}`);
    oval(g, dye(red), BOX, HIGH, WIDE, WIDE * FLAT);
    oval(g, floor, BOX, HIGH + 0.8, WIDE - 2.6, (WIDE - 2.6) * FLAT);
    for (const { sweet, i, spot } of heaps) at(g, spot[0], spot[1] - 0.6, 0, 1, () => sweets[sweet](g, i));
    line(g, dye(red), 1.7, SWEETS.map((_, k) => `M${inBox(k + 0.5, 12).join(" ")} L${inBox(k + 0.5, WIDE - 2).join(" ")}`).join(" "));
    oval(g, dye(red), BOX, HIGH, 13, 13 * FLAT);
    line(g, dye(gold), 1, `M${BOX - 8} ${HIGH} a8 ${8 * FLAT} 0 1 0 16 0 a8 ${8 * FLAT} 0 1 0 -16 0`);
    line(g, dye(gold), 0.9, `M${BOX - WIDE + 0.5} ${HIGH} A${WIDE} ${WIDE * FLAT} 0 0 0 ${BOX + WIDE - 0.5} ${HIGH}`);
  };
  const table = (g: Pen) => {
    line(g, woodDark, 4.4, `M-6 ${TABLE} V-1 M110 ${TABLE} V-1`);
    fill(g, woodDark, `M-14 ${TABLE} H118 V${TABLE + 4.6} H-14 Z`);
    fill(g, wood, `M0 ${TABLE - 25} H104 L118 ${TABLE} H-14 Z`);
  };
  /** What lies about here says who it was. */
  const wrappers = (g: Pen) => {
    for (const [x, y, turn] of [[-5, -4.4, 0.2], [4, -9.4, -0.5], [13, -4, 0.9], [89, -5, 0.4], [79, -4, -0.7]] as const) at(g, x, TABLE + y, turn, 1, () => {
      fill(g, pick("#fffdf8", "#e8e2d8"), "M-2.6 -1.6 H2.6 V1.6 H-2.6 Z M-2.4 0 L-5.4 -2 V2 Z M2.4 0 L5.4 -2 V2 Z");
      line(g, pick("#4a78a8", "#5d86ad"), 0.8, "M-1.4 -1.2 V1.2 M1.4 -1.2 V1.2");
      line(g, dye(red), 1, "M0 -.5 v1");
    });
  };

  /** The good room behind: a long low chest with the pictures of the family and the television, and the little orange tree. */
  const room = (g: Pen) => {
    fill(g, pale, "M-272 -4 V-26 H-70 V-4 Z");
    fill(g, near, "M-276 -29 H-66 v3.4 H-276 Z M-268 0 v-4.4 h6 V0 Z M-80 0 v-4.4 h6 V0 Z");
    line(g, near, 1, "M-214 -22 V-7 M-140 -22 V-7 M-219 -15 v3 M-209 -15 v3 M-145 -15 v3 M-135 -15 v3");
    fill(g, near, "M-258 -29 v-17 h13 v17 Z M-239 -29 v-12 h17 v12 Z");
    fill(g, pale, "M-256 -31 v-13 h9 v13 Z M-237 -31 v-8 h13 v8 Z");
    // Willow twigs with their silver buds in a vase: that is what stands in every good room now.
    at(g, 0, 4, 0, 1, () => {
      fill(g, near, "M-184 -33 C-193 -38 -192 -47 -184 -50 V-56 h-2 v-2 h14 v2 h-2 V-50 C-166 -47 -165 -38 -174 -33 Z");
      line(g, near, 1, "M-180 -57 Q-184 -72 -194 -84 M-179 -57 Q-179 -76 -176 -92 M-178 -57 Q-172 -70 -162 -79");
      for (const [x, y] of [[-183, -66], [-187, -75], [-192, -82], [-180.4, -71], [-177, -79], [-178, -87], [-174, -66], [-168.6, -71], [-164, -78]] as const) oval(g, near, x, y, 1.7, 2.6, 0.2);
    });
    fill(g, near, `M${TV - 34} -35 V-74 H${TV + 34} V-35 Z M${TV - 16} -29 l3 -6 h26 l3 6 Z`);
    fill(g, near, "M174 0 L171 -15 H199 L196 0 Z M169 -15 h32 v-3.4 h-32 Z M183.6 -18 h2.8 v-12 h-2.8 Z");
    for (const [ox, oy, r] of [[185, -36, 12], [176, -31, 8], [194, -31, 8], [185, -49, 8]] as const) oval(g, pale, ox, oy, r);
    for (const [ox, oy] of [[178, -38], [187, -33], [192, -41], [184, -45], [174, -30], [196, -30], [188, -52]] as const) oval(g, hint(gold, 0.42), ox, oy, 2);
  };
  /** The great gala of the evening runs in every living room, also where nobody looks any more. One tone after another, very slowly. */
  const gala = (g: Pen, t: number) => {
    const [now, k] = [Math.floor(t / 15), smooth(((t % 15) - 9) / 6)];
    const shown = [0, 1, 2].map((i) => NUMBERS[now % 4][i] + (NUMBERS[(now + 1) % 4][i] - NUMBERS[now % 4][i]) * k) as unknown as Rgb;
    fill(g, hint(shown, 0.4), `M${TV - 31.6} -37.4 V-71.6 H${TV + 31.6} V-37.4 Z`);
  };

  /** Asleep over it. The back goes up and down behind the box, one arm hangs over the edge and the other lies in it, its hand at `hand`. */
  const sleeper = (g: Pen, breath: number, smiles: number) => {
    const back = 1.5 * breath;
    fill(g, pick("#4b5f92", "#566798"), `M34 -36 C36 -58 44 ${-74 - back} 62 ${-77 - back} C80 ${-79 - back} 95 ${-66 - back * 0.6} 98 -36 Z`);
    line(g, pick("#38497a", "#42527e"), 1, `M88 ${-62 - back * 0.5} Q91 -52 90 -42`);
    fill(g, pick("#fbeed8", "#d9cbb6"), `M45 ${-65 - back * 0.4} Q47 ${-74 - back} 56 ${-76.6 - back} L59 ${-72 - back} Q52 -70 51 -61 Z`);
    at(g, CHIN[0], CHIN[1] - back * 0.5, LIES + 0.02 * breath, 1.3, () => {
      head(g, { skin: skins.fair, hair: "short", ink: pick("#5a4034", "#68493d") }, { open: 0, gaze: [-0.35, 0.3], laughs: 0, says: 0.42 * (1 - smiles) * (0.7 + 0.3 * breath) });
      for (const [x, y] of [[-4.6, -1.6], [-3.4, -4.4], [1.6, -1.6], [2.4, -4]] as const) oval(g, pick("#c98f2c", "#b58239"), x, y, 0.75, 0.6);
    });
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => room(g));
        court(g, { end: "open" });
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => gala(g, t));
        const s = t % ROUND;
        // Still asleep, it feels about whether there is not one left. There is not.
        const feels = smooth((s - 7) / 1.2) * (1 - smooth((s - 12.4) / 1.4));
        const smiles = smooth((s - 1) / 0.6) * (1 - smooth((s - 4) / 0.8)) + smooth((s - 13.6) / 0.6) * (1 - smooth((s - 16.6) / 0.8));
        const breath = Math.sin(beat * 13);
        const hand = mix([64, HIGH - 5.4 + 0.3 * breath], [71 + 6.5 * Math.sin(beat * 31), HIGH + 1 + 4.6 * Math.cos(beat * 31)], feels);
        const flicker = Math.sin(beat * 37) * Math.sin(beat * 13);
        shed(g, CANDLE, FOOT - 20, 48, 0.56 + 0.03 * flicker);
        table(g);
        sleeper(g, breath, smiles);
        box(g);
        wrappers(g);
        // One arm under the head, over the edge; and the other, with the hand where the coins were.
        arm(g, pick("#38497a", "#42527e"), 6.4, skins.fair, [40, -59], [28, -57], [9, HIGH - 5]);
        arm(g, pick("#5a70a6", "#6476aa"), 7, skins.fair, [70, -69 - breath], [77, -58 + 2 * feels], hand);

        // On the last evening one stays up as long as the candle does.
        fill(g, dye(gold), `M${CANDLE - 6} ${FOOT - 2} h12 l-1.6 -2.6 h-8.8 Z`);
        fill(g, dye(red), `M${CANDLE - 3} ${FOOT - 4} V${FOOT - 20} q3 -1.6 6 0 V${FOOT - 4} Z`);
        line(g, pick("#5a4a50", "#3a2c30"), 0.8, `M${CANDLE} ${FOOT - 20.6} v-2.4`);
        if (burns) at(g, CANDLE, FOOT - 22, 0.08 * flicker, 1, () => {
          fill(g, "#ffb14e", "M-2.6 0 C-3.6 -3 -.6 -5 0 -9.6 C.8 -5 3.6 -3 2.6 0 Q0 2 -2.6 0 Z");
          fill(g, "#fff1cc", "M-1.3 0 C-1.8 -1.8 -.2 -2.8 0 -5 C.4 -2.8 1.8 -1.8 1.3 0 Q0 1 -1.3 0 Z");
        });
      },
    },
  };
};
