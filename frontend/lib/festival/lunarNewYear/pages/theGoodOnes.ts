import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen, type Rgb } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow } from "../../joints";
import { mix, people, type Place } from "../../people";
import { quietCourt } from "./quietCourt";

/** The middle of the box, how large it is, and how flat it looks from where one stands. */
const [BOX, HIGH, WIDE, FLAT] = [19, -39, 40, 0.46];
/** The front edge of the low table, and where the candle stands on it. */
const [TABLE, CANDLE, FOOT] = [-13, 140, -27];
/** One look after another round the box, from the one in front; the empty one is at the right, where the child sits. */
const SWEETS = ["coin", "seed", "none", "peanut", "melon", "kumquat", "coconut", "lotus"] as const;
type Sweet = Exclude<(typeof SWEETS)[number], "none">;
const ROUND = 20;
/** A place in the box, `turn` eighths round from the front and `far` from the middle. */
const inBox = (turn: number, far: number): Place => [BOX + Math.sin((turn / 8) * TAU) * far, HIGH + Math.cos((turn / 8) * TAU) * far * FLAT];

/** The child sits behind the table, beside the box: its two shoulders, where its chin is, and how far its head has gone over to the side. */
const [LEFT, RIGHT, CHIN, LIES]: [Place, Place, Place, number] = [[75, -46], [113, -46], [100.4, -45.4], -1.62];
/** The middle of the television behind, and the colours that one number of the gala after another throws on it. */
const TV = -112;
const NUMBERS: readonly Rgb[] = [[236, 192, 116], [232, 128, 116], [126, 170, 214], [214, 138, 182]];

/** Topics: the box of sweets with its eight kinds, for a sweet year. Seven are still full. The good ones are gone, and whoever wanted to stay up until midnight sits beside it, the head on the folded arms, and sleeps. */
export const theGoodOnes: MakeOwnPage = (look) => {
  const { court, pick, dye, red, gold, burns, shed } = quietCourt(look);
  const { skins, head } = people(pick);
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
    line(g, woodDark, 4.4, `M-34 ${TABLE} V-1 M150 ${TABLE} V-1`);
    fill(g, woodDark, `M-42 ${TABLE} H158 V${TABLE + 4.6} H-42 Z`);
    fill(g, wood, `M-28 ${TABLE - 25} H144 L158 ${TABLE} H-42 Z`);
  };
  /** What lies about here says who it was. */
  const wrappers = (g: Pen) => {
    for (const [x, y, turn] of [[-29, -5, 0.2], [58, -5, -0.6], [70, -9, 0.3], [80, -4, 0.9], [106, -6, -0.3], [118, -10.4, 0.5]] as const) at(g, x, TABLE + y, turn, 1, () => {
      // Smoothed out and empty.
      fill(g, pick("#fffdf8", "#e8e2d8"), "M-5.6 -1.4 L-2.6 -.9 L-1.6 -2.5 L1.8 -1.9 L2.8 -1 L5.8 -2 L5.2 1.6 L2.6 1 L1.4 2.3 L-1.8 1.9 L-2.8 1.1 L-5.2 2 Z");
      line(g, pick("#4a78a8", "#5d86ad"), 0.8, "M-2.2 -1 L-2.4 1 M2.2 -1 L2 1.2");
      line(g, pick("#cfc7ba", "#a9a196"), 0.5, "M-1 -1.4 L.6 .2 L-.4 1.4 M-4.8 -.4 l1.4 .6 M3.4 .2 l1.4 -.8");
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
    g.translate(16, 0);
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

  /** Half an arm of a child that would stand 72 high. */
  const HALF_ARM = 16;
  const [cloth, sleeveInk, seam] = [pick("#4b5f92", "#566798"), pick("#6f86bd", "#7689bb"), pick("#38497a", "#42527e")];
  /** Its back, bent forward behind the table: it goes up and down with every `breath`. */
  const back = (g: Pen, breath: number) => {
    const up = 1.3 * breath;
    fill(g, cloth, `M68 -36 C67 ${-50 - up} 78 ${-58 - up} 95 ${-59 - up} C111 ${-59.6 - up} 121 ${-51 - up} 121 -36 Z`);
  };
  /** An arm that lies on the table, with a darker edge so that it does not run into the other one. */
  const lies = (g: Pen, shoulder: Place, joint: Place, hand: Place) => {
    const cuff = mix(hand, joint, 0.26);
    line(g, seam, 8.4, `M${shoulder.join(" ")} L${joint.join(" ")} L${cuff.join(" ")}`);
    line(g, sleeveInk, 6.8, `M${shoulder.join(" ")} L${joint.join(" ")} L${cuff.join(" ")}`);
    oval(g, skins.fair.skin, hand[0], hand[1], 3.6, 3);
  };
  /** Its neck goes back into the collar, at the shoulders. */
  const face = (g: Pen, breath: number, smiles: number) => {
    line(g, skins.fair.shade, 9, `M${CHIN[0] - 3} ${CHIN[1] - 1} L106 -47.6`);
    fill(g, cloth, "M103 -55 C107 -52.4 108 -47 106.4 -41 L114 -40 L113 -51 Z");
    line(g, seam, 1.8, "M103 -55 C107 -52.4 108 -47 106.4 -42");
    at(g, CHIN[0], CHIN[1] - 0.6 * breath, LIES + 0.02 * breath, 1.25, () => head(g, { skin: skins.fair, hair: "fringe", ink: pick("#3a3038", "#4a4250") }, { open: 0, gaze: [-0.2, 0.2], says: 0.3 * (1 - smiles) * (0.6 + 0.4 * breath) }));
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
        // For that the elbow moves a little, and the hand goes round it over the table, towards us and into the box.
        const upper = 1.62 + (0.74 + 0.13 * Math.sin(beat * 31)) * feels;
        const lower = -0.03 + (3.4 + 0.2 * Math.cos(beat * 31)) * feels;
        const joint: Place = [LEFT[0] + HALF_ARM * Math.cos(upper), LEFT[1] + HALF_ARM * Math.sin(upper)];
        const hand: Place = [joint[0] + HALF_ARM * Math.cos(lower), joint[1] + HALF_ARM * Math.sin(lower) * (lower < Math.PI ? 0.75 : 1)];
        const flicker = Math.sin(beat * 37) * Math.sin(beat * 13);
        shed(g, CANDLE, FOOT - 20, 48, 0.56 + 0.03 * flicker);
        back(g, breath);
        table(g);
        box(g);
        wrappers(g);
        // The head lies on both arms, its cheek in the sleeve, and the arm next to the box goes out from under it.
        lies(g, LEFT, joint, hand);
        face(g, breath, smiles);
        lies(g, RIGHT, elbow(RIGHT, [86, -30], HALF_ARM, [1, 1]), [86, -30]);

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
