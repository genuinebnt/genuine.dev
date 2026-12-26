import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks } from "../../small";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** Where the two stand, the one behind the hedge and the one before it; how high the hedge is; and the box for what has been given. */
const [BEHIND, BEFORE, HEDGE, BOX] = [66, 18.6, -47, -30];
/** How long each half of their arms is. What is further away than both halves, one has to go to. */
const ARM = 12.2;
/** From the lantern at its right to where it bends down at the left. */
const [HEDGE_FROM, HEDGE_TO, LANTERN] = [-22, 98, 109];
/** One pot in twenty seconds: when it is taken, when it stands in the box, and when the next one comes up. */
const [ROUND, TAKEN, DOWN, NEXT] = [20, 4.4, 9.4, 15.4];
/** One cherry tree looks over the neighbours' roofs. */
const TREES: readonly FarTree[] = [[-262, 1.08]];
/** How far the one before it has to go to the box. */
const STEPS = 18.6;
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Guestbook: the first word over the hedge after the winter. One sees no more than a hat and two eyes, and a pot with something green in it comes across. */
export const overTheHedge: MakeOwnPage = (look) => {
  const { garden, pick, warm, stone, stoneDark } = mossGarden(look);
  const { burns, shed, glass } = lamplight(look, warm);
  const { skins, head, arm } = people(pick);
  const far = farAway(look, { day: [132, 116, 104], night: [184, 168, 160] });
  const { pale, near, hint, window, behind } = far;
  const { trunks, crowns, roof, wood, woodDark } = inJapan(look, far);
  const [green, greenLight, greenDark] = [pick("#8db476", "#5f7f58"), pick("#aacb8a", "#76976a"), pick("#76a062", "#4d6b49")];
  const [clay, clayDark] = [pick("#cd7f58", "#b06f50"), pick("#b0663f", "#92583e")];

  /** The backs of two houses, each with a step under its long window, and before the first the poles for the washing. */
  const houses = (g: Pen) => {
    trunks(g, TREES);
    for (const [x, half, h] of [[-206, 36, 40], [182, 38, 36]] as const) {
      fill(g, pale, `M${x - half} 0 V${-h} H${x + half} V0 Z`);
      roof(g, near, x, -h, half + 9, 20, 0.44);
      fill(g, near, `M${x - half + 7} -8 v-22 h30 v22 Z M${x - half + 3} -7 h38 v3 h-38 Z M${x + half - 22} -28 h13 v11 h-13 Z`);
      line(g, pale, 1, `M${x - half + 14.5} -8 v-22 M${x - half + 22} -8 v-22 M${x - half + 29.5} -8 v-22 M${x - half + 7} -19 h30`);
    }
    if (burns) fill(g, window(warm, 0.42), "M-192 -28 h13 v11 h-13 Z");
    for (const x of [-154, -74]) line(g, near, 2, `M${x} 0 V-57 M${x} -50 l-3.6 -4 M${x} -50 l3.6 -4`);
    line(g, near, 1.8, "M-162 -51.4 H-66");
  };
  /** Washing in the wind of the first warm day. A kimono hangs with the pole through both its sleeves. */
  const washing = (g: Pen, beat: number) => {
    const top = -51;
    const blows = (i: number) => 2.2 * Math.sin(beat * 9 - i * 0.9) + 1.2 * Math.sin(beat * 16 + i);
    const cloth = (x: number, w: number, h: number, i: number, ink: string) => {
      const [a, b] = [blows(i), blows(i + 0.7)];
      fill(g, ink, `M${x} ${top} H${x + w} Q${x + w + b * 0.3} ${top + h * 0.5} ${x + w + b} ${top + h} Q${x + w / 2 + a} ${top + h + 1.6} ${x + a} ${top + h} Q${x + a * 0.3} ${top + h * 0.5} ${x} ${top} Z`);
    };
    const [indigo, rose] = [hint([92, 130, 184], 0.34), hint([222, 120, 136], 0.36)];
    fill(g, indigo, `M-149 ${top - 1} h13 v14 l${blows(0) * 0.3} 2 h-13 Z M-122 ${top - 1} h13 v16 h-13 l${blows(0) * 0.3} -2 Z`);
    cloth(-136, 14, 36, 0.4, indigo);
    cloth(-104, 9, 15, 2, rose);
    cloth(-91, 11, 22, 3, near);
  };

  const q = seeded(31);
  const leaves = Array.from({ length: 46 }, (_, i) => [HEDGE_FROM + 6 + q() * (HEDGE_TO - HEDGE_FROM - 14), HEDGE + 4 + q() * 42, q() * 3 - 1.5, i % 3] as const);
  /** The hedge, cut last week, with its new leaves. */
  const hedge = (g: Pen) => {
    const bumps = Array.from({ length: 15 }, (_, i) => `q${i % 2 ? 3 : 4} ${-2.4 - (i % 3)} 7 0`).join(" ");
    fill(g, green, `M${HEDGE_FROM} 1 C${HEDGE_FROM - 6} -14 ${HEDGE_FROM - 5} -34 ${HEDGE_FROM + 6} ${HEDGE + 1} ${bumps} L${HEDGE_TO} ${HEDGE} V1 Z`);
    fill(g, greenDark, `M${HEDGE_FROM} 1 C${HEDGE_FROM - 3} -7 ${HEDGE_FROM + 10} -9 30 -7 C60 -5 80 -10 ${HEDGE_TO} -8 V1 Z`);
    for (const [x, y, turn, kind] of leaves) at(g, x, y, turn, 1, () => fill(g, kind ? greenLight : greenDark, "M-2.6 0 Q0 -2.4 2.6 0 Q0 2.4 -2.6 0 Z"));
    // Two canes of bamboo hold it, tied with black string.
    for (const y of [-13, -32]) {
      line(g, pick("#d3b36c", "#a08a58"), 3.4, `M${HEDGE_FROM - 5} ${y} H${HEDGE_TO}`);
      line(g, pick("#b08f4c", "#83714a"), 1, `M${HEDGE_FROM + 13} ${y - 1.6} v3.2 M${HEDGE_FROM + 47} ${y - 1.6} v3.2 M${HEDGE_FROM + 81} ${y - 1.6} v3.2`);
      line(g, pick("#4a4240", "#38353c"), 1.3, `M${HEDGE_FROM + 28} ${y - 2} l3 4 m0 -4 l-3 4 M${HEDGE_FROM + 64} ${y - 2} l3 4 m0 -4 l-3 4`);
    }
  };
  /** The stone lantern at the end of the hedge, 66 high, with a light in it for whoever has come to talk. */
  const lantern = (g: Pen) => at(g, LANTERN, 0, 0, 1, () => {
    fill(g, stone, "M-12 1 L-10 -5 H10 L12 1 Z M-4.6 -5 L-3.8 -31 H3.8 L4.6 -5 Z M-6 -31 L-11 -37 H11 L6 -31 Z M-8 -37 V-51 H8 V-37 Z M-16 -50 Q-7 -53 -4 -60 H4 Q7 -53 16 -50 L14 -47.6 H-14 Z M-3 -60 C-4 -64 -1 -65 0 -67.6 C1 -65 4 -64 3 -60 Z");
    fill(g, stoneDark, "M3 1 L2.6 -5 H10 L12 1 Z M1.4 -5 L1 -31 H3.8 L4.6 -5 Z M2 -31 L4 -37 H11 L6 -31 Z M4 -50 Q2 -54 1 -60 H4 Q7 -53 16 -50 L14 -47.6 H4 Z");
    fill(g, glass("#e9e2d2", "#ffd694"), "M-4.6 -39.4 V-47.4 H4.6 V-39.4 Z");
    line(g, stoneDark, 1.1, "M0 -39.4 V-47.4 M-4.6 -43.4 H4.6");
    fill(g, pick("#9cb676", "#6f8659"), "M-14.6 -50.6 Q-9 -53 -6.4 -56 Q-5 -52 -9 -50 Z M-10.6 -3.4 Q-6 -7 -2 -5 L-4 -3 Z");
  });
  /** A pot and what has come up in it, its middle at the rim. */
  const pot = (g: Pen, nods: number) => {
    line(g, greenDark, 1.7, `M0 0 Q${nods} -6 ${nods * 1.6} -10`);
    for (const side of [-1, 1]) at(g, nods * 1.6, -10, side * 0.2 + nods * 0.08, 1, () => fill(g, pick("#8cc152", "#7eab52"), `M0 0 C${side * 2} -6 ${side * 8} -7 ${side * 9.6} -3 C${side * 7} 1 ${side * 3} 2 0 0 Z`));
    fill(g, clay, "M-6 0 L-4.4 10.6 H4.4 L6 0 Z");
    fill(g, clayDark, "M-7 -1.6 h14 v4 h-14 Z");
  };
  const box = (g: Pen, isFront: boolean) => at(g, BOX, 0, 0, 1, () => {
    if (!isFront) return fill(g, woodDark, "M-19 -21 H19 V0 H-19 Z");
    fill(g, wood, "M-20 1 V-20 H20 V1 Z");
    line(g, woodDark, 1, "M-20 -13 H20 M-20 -6 H20 M-15 -20 V1 M15 -20 V1");
  });
  /** Whoever lives over there: a hat, two eyes, and both hands. */
  const neighbour = (g: Pen, gaze: Place, open: number, isMerry: boolean, lifts: number) => {
    head(g, { skin: skins.tan, hair: "short", ink: pick("#3a3038", "#3c3540") }, { gaze, open, isMerry, brows: 0.8 });
    const [x, y] = [gaze[0] * 1.4, -14.4 - lifts];
    fill(g, pick("#d9b56a", "#b79a62"), `M${x - 17} ${y} C${x - 10} ${y - 5} ${x + 10} ${y - 5} ${x + 17} ${y} C${x + 10} ${y + 3.6} ${x - 10} ${y + 3.6} ${x - 17} ${y} Z`);
    fill(g, pick("#e9cb84", "#c9ac70"), `M${x - 9} ${y - 1} C${x - 9} ${y - 13} ${x + 9} ${y - 13} ${x + 9} ${y - 1} Q${x} ${y + 1} ${x - 9} ${y - 1} Z`);
    line(g, pick("#c3594c", "#a64f45"), 2.4, `M${x - 8.6} ${y - 2.4} Q${x} ${y - 0.6} ${x + 8.6} ${y - 2.4}`);
  };
  /** The one with the beard, 64 high, in the old jacket for the garden, a towel round the neck. */
  const old = (g: Pen, hands: readonly [Place, Place], gaze: Place, laughs: number, isMerry: boolean, bends: number, breath: number, walks: number) => {
    const reach = (g: Pen, ink: string, wide: number, shoulder: Place, hand: Place, side: Place) => arm(g, ink, wide, skins.fair, shoulder, elbow(shoulder, hand, ARM, side), hand);
    const [cotton, cottonDark] = [pick("#4f6b9c", "#56709b"), pick("#3f5783", "#465d85")];
    // `walks` goes round once with every two steps.
    for (const side of [-1, 1]) at(g, 2.6 * Math.sin(walks) * side, Math.min(0, 2.4 * Math.cos(walks) * side) * Math.abs(Math.sin(walks / 2 + 0.001)), 0, 1, () => {
      fill(g, pick("#8a7a66", "#75695c"), side < 0 ? "M-7 -20 H1 L0 -12 L-1.2 -2 H-6.6 Z" : "M-1 -20 H7 L6.4 -2 H1 L0 -12 Z");
      fill(g, pick("#5f8a5b", "#527452"), side < 0 ? "M-8.6 1 V-9 H-1 V1 Z M-9.6 1 q0 -3 3 -3.4 l5 0 V1 Z" : "M.8 1 V-9 H8.4 V1 Z M8.4 1 h2.4 q0 -3 -3 -3.4 Z");
    });
    at(g, 0, -20, bends, 1, () => at(g, 0, 20, 0, 1, () => {
      const turned = ([x, y]: Place): Place => [x * Math.cos(bends) + (y + 20) * Math.sin(bends), -20 - x * Math.sin(bends) + (y + 20) * Math.cos(bends)];
      reach(g, cottonDark, 6.4, [5, -41], turned(hands[1]), [0.6, 1]);
      fill(g, cotton, `M-10.4 -15 C${-11.8 - breath * 0.4} -28 -10.4 -42 -4 -45.8 H4 C10.4 -42 ${11.8 + breath * 0.4} -28 10.4 -15 Q0 -12.4 -10.4 -15 Z`);
      line(g, cottonDark, 1.2, "M-3 -46 L2.4 -31 V-14 M6 -44 L-2 -28 M2.4 -24 l5 2.6 M2.4 -24 l4 -2");
      at(g, 0, -47.4, 0.05 * gaze[0], 1, () => head(g, { skin: skins.fair, hair: "short", ink: pick("#d9d6d2", "#b9b6b6"), beard: pick("#efece7", "#cfccca") }, { gaze, laughs, isMerry }));
      line(g, pick("#fffdf8", "#dcd6cc"), 4, "M-6 -45.6 Q0 -41.6 6.4 -45.6 M5 -44 L6.6 -34");
      line(g, pick("#7fa6cc", "#6d8fb0"), 1.2, "M4.7 -36.4 l3.7 -.4");
      reach(g, pick("#6480b2", "#637ea9"), 6.6, [-6, -40.4], turned(hands[0]), [-0.3, 1]);
    }));
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => houses(g));
        garden(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => {
          crowns(g, beat, TREES);
          washing(g, beat);
        });
        const breath = Math.sin(beat * 15);
        const gives = s < NEXT ? 1 - smooth((s - TAKEN - 0.2) / 1.1) : 1;
        const takes = between(s, 1.2, DOWN - 0.4, 0.9);
        const has = smooth((s - TAKEN) / 0.9);
        const puts = between(s, DOWN - 2, DOWN + 0.2, 1.2);
        const thanks = between(s, DOWN + 1.6, NEXT - 0.4, 0.7);

        // Over the hedge, to him; a good look at it; and then into the box with it.
        const offered: Place = [BEHIND - 26 - 2.2 * between(s, 1, NEXT - 2, 1.6), HEDGE - 13 + 34 * (1 - Math.min(1, s < TAKEN + 1 ? 1 : smooth((s - NEXT) / 1.8))) + 0.6 * breath];
        // He goes over to the box with it, for nobody has arms as long as that.
        const over = between(s, TAKEN + 1.8, DOWN + 0.8, 1.6);
        const stands = BEFORE - STEPS * over;
        const held: Place = [stands + 13, -36];
        const boxed: Place = [BOX + 11, -1];
        const overBox: Place = [BOX + 12, -34];
        const where = s >= NEXT ? offered : mix(mix(mix(offered, held, has), overBox, smooth((s - DOWN + 2.6) / 1.4)), boxed, smooth((s - DOWN + 1.2) / 1.1));
        const isOver = s < TAKEN || s >= NEXT;
        const isInBox = s > DOWN - 1.2 && s < NEXT;
        const nods = 1.2 * Math.sin(beat * 21) + 1.4 * Math.sin(s * 5) * between(s, 0.4, 7, 0.6);

        const drawPot = () => at(g, ...where, 0.05 * nods, 1, () => pot(g, nods));

        shed(g, LANTERN, -43, 38, 0.5 + 0.02 * breath);
        // Behind the hedge.
        const bobs = 0.8 * breath + 2.2 * thanks * Math.abs(Math.sin((s - DOWN) * 2.6)) - 26 * between(s, NEXT - 2.4, NEXT - 1.2, 0.8);
        at(g, BEHIND, HEDGE + 1.6 - bobs, 0, 1, () => neighbour(g, [-0.9, 0.3 - 0.5 * thanks], blinks(t, 6.4), thanks > 0.5 || (s > 2 && s < TAKEN), 3 * thanks));
        const palm = mix([BEHIND - 18, HEDGE + 16], [offered[0], offered[1] + 6], gives);
        for (const [from, to, ink] of [[-8, 5, pick("#4a7f9c", "#4a7189")], [-14, -5, pick("#5b93b0", "#58829a")]] as const) {
          const [shoulder, hand]: readonly Place[] = [[BEHIND + from, HEDGE + 8], [palm[0] + to, palm[1]]];
          const bends = elbow(shoulder, hand, ARM, [-0.4, 1]);
          line(g, ink, 5.8, `M${shoulder}L${bends}L${mix(bends, hand, 0.8)}`);
        }
        if (isOver) drawPot();
        for (const dx of [5, -5]) oval(g, skins.tan.skin, palm[0] + dx, palm[1], 2.8, 2.6);
        hedge(g);
        lantern(g);
        box(g, false);
        for (const [x, lean] of [[-12, -0.6], [-2, 0.7]] as const) at(g, BOX + x, -17, 0, 0.94, () => pot(g, lean + 0.5 * Math.sin(beat * 12 + x)));

        const reach: readonly [Place, Place] = [[where[0] - stands - 6, Math.min(-19.6, where[1] + 6)], [where[0] - stands + 5, Math.min(-19.6, where[1] + 7)]];
        const down: readonly [Place, Place] = [[-9, -21], [11, -21]];
        const waving: Place = [17, -52 + 2 * Math.sin(s * 9)];
        const busy = Math.min(1, takes);
        const gaze: Place = [0.9 - 1.7 * puts - 0.2 * has * (1 - puts) * (1 - thanks) * (s < NEXT ? 1 : 0), -0.3 + 0.9 * has * (s < NEXT ? 1 : 0) * (1 - thanks) * (1 - smooth((s - DOWN - 0.6) / 0.6))];
        if (isInBox) drawPot();
        at(g, stands, 0, 0, 1, () => old(g, [mix(down[0], reach[0], busy), mix(mix(down[1], reach[1], busy), waving, thanks)], gaze, 0.7 * Math.max(between(s, -1, 2, 0.6), smooth((s - 18) / 1.4), thanks), s > TAKEN + 0.6 && s < DOWN - 2, -0.4 * puts, breath, over * TAU * 1.5));
        if (!isInBox && !isOver) drawPot();
        box(g, true);
      },
    },
  };
};
