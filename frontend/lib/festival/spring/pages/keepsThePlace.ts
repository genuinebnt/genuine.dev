import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks } from "../../small";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** The cloth from its left to its right end, as far as the wind gets under it, and who sits on it. */
const [LEFT, RIGHT, LOOSE, KEEPER] = [-112, 146, -72, 34];
/** Ten cups, one for each who is going to come: where each stands, and how far back. */
const CUPS: readonly Place[] = [[-62, -5.6], [-46, -1.6], [-30, -6], [-12, -2], [2, -6.4], [82, -6.4], [96, -1.8], [106, -6], [118, -2.2], [128, -6.2]];
const [LANTERN, SHOES] = [68, 164];
/** A long row of cherry trees along the moat. */
const TREES: readonly FarTree[] = [[-292, 0.6], [-134, 0.66], [-84, 0.54], [190, 0.62]];
const ROUND = 20;
/** How long each half of an arm is. */
const ARM = 11.4;
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Follow: the one who keeps the place for everybody. Since sunrise, on a very large blue cloth, with ten cups put out. They said they would be here soon. */
export const keepsThePlace: MakeOwnPage = (look) => {
  const { garden, pick, warm, petal } = mossGarden(look);
  const { shed, glass, burns } = lamplight(look, warm);
  const { skins, head, arm } = people(pick);
  const far = farAway(look, { day: [112, 116, 140], night: [160, 166, 200] });
  const { pale, near, window, behind } = far;
  const { trunks, crowns, roof } = inJapan(look, far);
  const [blue, blueDark, blueLight] = [pick("#4a8fcb", "#4579a8"), pick("#3674ad", "#36638c"), pick("#79b2e0", "#6696c0")];
  const [jumper, jumperDark] = [pick("#5a8fa6", "#527f94"), pick("#457486", "#426a7b")];
  const [jeans, jeansDark, sock] = [pick("#5b6274", "#5a6278"), pick("#474d5e", "#464c60"), pick("#f3efe6", "#d2ccc1")];
  const [wool, woolDark, woolLight] = [pick("#c9544a", "#aa4c45"), pick("#9f3d38", "#873d3a"), pick("#f0cfa0", "#c9ab84")];

  /** The castle on its wall of large stones, a smaller floor on every larger one. */
  const castle = (g: Pen) => {
    trunks(g, TREES);
    at(g, -214, 0, 0, 1, () => {
      fill(g, near, "M-48 0 C-40 -8 -37 -16 -36 -25 H36 C37 -16 40 -8 48 0 Z");
      line(g, pale, 1, "M-40 -8 H40 M-37 -16.6 H37 M-22 -8 v-8.6 M-4 -8 v-8.6 M16 -8 v-8.6 M-12 -16.6 v-8 M8 -16.6 v-8 M27 -16.6 v-8 M-30 0 v-8 M4 0 v-8 M28 0 v-8");
      for (const [y, half, high, up] of [[-25, 30, 13, 8], [-44, 22, 12, 7.4], [-62, 14, 11, 12]] as const) {
        fill(g, pale, `M${-half} ${y} V${y - high - 2} H${half} V${y} Z`);
        roof(g, near, 0, y - high, half + 8, up, 0.56);
        fill(g, near, [-0.66, 0, 0.66].map((k) => `M${k * half - 1.8} ${y - 3} v-5.6 h3.6 v5.6 Z`).join(" "));
      }
      // One gable, and on the ridge the two golden fish that keep fire away.
      fill(g, near, "M-13 -45 L0 -54 L13 -45 Z M-8 -86 q-2.6 -3 -.6 -6 q.4 3 3 4 l-.4 2 Z M8 -86 q2.6 -3 .6 -6 q-.4 3 -3 4 l.4 2 Z");
      if (burns) fill(g, window(warm, 0.42), "M-1.8 -47 v-5.6 h3.6 v5.6 Z M-21.6 -28 v-5.6 h3.6 v5.6 Z");
    });
  };

  const cup = (g: Pen, [x, y]: Place) => at(g, x, y, 0, 1, () => {
    fill(g, pick("#fffdf8", "#dcd7ce"), "M-3.6 -8 H3.6 L2.6 0 H-2.6 Z");
    fill(g, pick("#e58aa0", "#c97a8e"), "M-3.3 -5.6 H3.3 L3 -3 H-3 Z");
    oval(g, pick("#e6dfd2", "#b9b3a9"), 0, -8, 3.6, 0.9);
  });
  /** The cloth lies on the grass, held down at its corners by whatever there was. */
  const cloth = (g: Pen) => {
    fill(g, blue, `M${LOOSE} 1 V-9.6 H${RIGHT - 13} L${RIGHT} 1 Z`);
    line(g, blueLight, 1, `M${LOOSE} -4.4 H${RIGHT - 7} M-32 -9 L-34 .6 M44 -9 L45 .6 M92 -9 L97 .6`);
    line(g, blueDark, 1.2, `M${LOOSE} .4 H${RIGHT}`);
    oval(g, pick("#b9bfc0", "#626b75"), RIGHT - 9, -3.4, 7, 4.4);
    oval(g, pick("#cfd4d4", "#75808a"), RIGHT - 11, -5, 3.4, 1.6);
  };
  /** Its loose corner. `lifts` is how far the wind gets under it. */
  const corner = (g: Pen, lifts: number, flaps: number) => {
    const [x, y] = [LEFT + 14 * lifts, 1 - (22 + 3 * flaps) * lifts];
    if (lifts > 0.02) fill(g, blueDark, `M${LOOSE + 2} 1 Q${LOOSE - 16} ${1 - 3 * lifts} ${x} ${y} L${x + 12} ${y - 7 * lifts} Q${LOOSE - 10} ${-6 - 9 * lifts} ${LOOSE + 2} -9.6 Z`);
    fill(g, blue, `M${LOOSE + 1} 1 Q${LOOSE - 18} ${1 + 2 * lifts} ${x} ${y} L${x + 13 - 5 * lifts} ${y - 10.6 + 7 * lifts} Q${LOOSE - 13} ${-9.6 - 4 * lifts} ${LOOSE + 1} -9.6 Z`);
    line(g, blueLight, 1, `M${LOOSE + 1} -4.4 Q${LOOSE - 16} ${-4.4 - 2 * lifts} ${x + 7 - 3 * lifts} ${y - 5.4 + 3 * lifts}`);
    oval(g, pick("#dfe6ec", "#a4b2c0"), x + 4.4, y - 1.8, 1.1);
  };
  /** What there will be to eat, in boxes, one on the other, and a cloth knotted round them. */
  const bundle = (g: Pen) => at(g, KEEPER - 40, -5, 0, 1, () => {
    const [silk, silkDark] = [pick("#8a6aa8", "#775f90"), pick("#6f5290", "#624d7a")];
    fill(g, silk, "M-13 0 L-14 -15 Q0 -19 14 -15 L13 0 Z");
    fill(g, silkDark, "M-14 -15 Q-4 -11 0 -16 Q4 -11 14 -15 L13.6 -9 Q3 -8 0 -14 Q-3 -8 -13.6 -9 Z");
    fill(g, silk, "M-2 -16 C-14 -26 -15 -16 -2 -14.6 Z M2 -16 C14 -26 15 -16 2 -14.6 Z");
    oval(g, silkDark, 0, -15.6, 3, 2.6);
  });
  const lantern = (g: Pen) => at(g, LANTERN, -4, 0, 1, () => {
    const green = pick("#5f7f6c", "#4c6658");
    line(g, pick("#7f8a93", "#69737d"), 1.2, "M-5.6 -15 C-6 -27 6 -27 5.6 -15");
    fill(g, green, "M-7 0 V-4.4 H7 V0 Z M-6 -14 L-4 -18.6 H4 L6 -14 Z");
    fill(g, glass("#f4efe2", "#ffdc9c"), "M-5 -4.4 V-14 H5 V-4.4 Z");
    line(g, green, 1, "M-5 -4.4 V-14 M5 -4.4 V-14");
  });
  /** Two shoes, side by side, their toes to the way home. */
  const shoes = (g: Pen) => {
    for (const x of [0, 13]) at(g, SHOES + x, 1, 0, 1, () => {
      fill(g, pick("#e8a13c", "#c48c40"), "M-5 0 V-5.4 Q-1.4 -4 1 -4 Q5.4 -3.4 5.6 0 Z");
      line(g, pick("#fffdf8", "#dcd7ce"), 1.4, "M-5 -.6 H5.6");
    });
  };

  /** A plaid blanket round the shoulders, open in front, 50 high with the head. `nods` is how far that has sunk; each arm comes out from under the edge of the blanket, `waves` the one and `sips` the other. */
  const keeper = (g: Pen, { nods, gaze, open, says, brows, laughs, waves, sips, drinks, flutters, breath }: { nods: number; gaze: Place; open: number; says: number; brows: number; laughs: number; waves: number; sips: number; drinks: number; flutters: number; breath: number }) => {
    const wide = breath * 0.4;
    // What the blanket is like from inside, and before it the knees, the jumper and two feet in socks.
    fill(g, woolDark, `M-20 -1 C-22 -14 -16 -29 -7 -31 H7 C16 -29 22 -14 20 -1 Z`);
    fill(g, jeans, "M-10 0 C-11 -12 -6 -14 0 -13 C6 -14 11 -12 10 0 Z");
    line(g, jeansDark, 1, "M0 -12.4 V-2");
    fill(g, jumper, "M-8.4 -11 C-9.6 -20 -8 -29 -4 -31.6 H4 C8 -29 9.6 -20 8.4 -11 Q0 -8.6 -8.4 -11 Z");
    line(g, jumperDark, 1.6, "M-4 -30.6 Q0 -27.6 4 -30.6");
    for (const side of [-1, 1]) fill(g, sock, `M${side * 0.6} 1 q${side * 0.6} -5 ${side * 5} -5 q${side * 4.6} 0 ${side * 4.6} 5 Z`);
    at(g, 0, -32.6 + 2.4 * nods, 0.24 * nods, 1, () => head(g, { skin: skins.fair, hair: "tail", ink: pick("#4a3630", "#5a4742"), hangs: 1 }, { gaze, open, says, brows, laughs }));

    // At rest it lies all under the blanket, the elbow too.
    const calls = mix([-13, -5], [-29.6 + flutters, -23 + 0.6 * flutters], waves);
    arm(g, jumper, 5.4, skins.fair, [-9, -25], elbow([-9, -25], calls, ARM, [-0.6, 1]), calls);
    // The lid of a flask, for the cups are for the others.
    const hand = mix([18, -10], mix([4, -20], [5.6, -30], drinks), sips);
    // When the hand is at the mouth, the elbow comes forward and is seen end on, all under the blanket.
    const sipping = mix(elbow([9, -24], hand, ARM, [0.3, 1]), [10, -26], drinks);
    // An edge, or the sleeve would be lost on the jumper and the hand would hang there alone.
    arm(g, jumperDark, 6.8, skins.fair, [9, -24], sipping, hand);
    arm(g, jumper, 5.4, skins.fair, [9, -24], sipping, hand);
    at(g, hand[0] - 3.4, hand[1] + 3.6, -0.34 * drinks, 1, () => {
      fill(g, pick("#5f7f6c", "#4c6658"), "M-4.2 -8 H4.2 L3.4 0 H-3.4 Z");
      line(g, pick("#c3cad0", "#8b939d"), 1.4, "M-4.2 -7.6 H4.2");
    });
    oval(g, skins.fair.skin, ...hand, 2.7);

    // The two halves of the blanket lie over all that. The one lifts a little when the arm goes out.
    const lifted = 3 * waves;
    const halves = `M-2.6 -32.4 C-14 -32 ${-20 - wide - lifted} -22 ${-23 - wide - lifted} -2 Q-16 .6 -9.4 -1.6 C-8.8 -12 -8 -24 -2.6 -32.4 Z M2.6 -32.4 C14 -32 ${20 + wide} -22 ${23 + wide} -2 Q16 .6 9.4 -1.6 C8.8 -12 8 -24 2.6 -32.4 Z`;
    for (const side of [-1, 1]) line(g, woolLight, 1.1, Array.from({ length: 7 }, (_, i) => `M${side * (10.4 + i * 1.95 + (side < 0 ? (lifted * i) / 7 : 0))} -1.4 l${side * 0.3} 2.6`).join(" "));
    fill(g, wool, halves);
    g.save();
    g.clip(new Path2D(halves));
    line(g, woolDark, 2.6, "M-9.6 -32 Q-15 -16 -14.4 0 M9.6 -32 Q15 -16 14.4 0 M-28 -20.6 Q0 -16 28 -20.6 M-28 -8.4 Q0 -4 28 -8.4");
    line(g, woolLight, 1, "M-13 -32 Q-20 -16 -19.4 0 M13 -32 Q20 -16 19.4 0 M-28 -14.6 Q0 -10 28 -14.6");
    line(g, woolLight, 1.6, "M-2.6 -32.4 C-8 -24 -8.8 -12 -9.4 -1.6 M2.6 -32.4 C8 -24 8.8 -12 9.4 -1.6");
    g.restore();
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => castle(g));
        garden(g);
        cloth(g);
        for (const each of CUPS.filter(([, y]) => y < -4)) cup(g, each);
        bundle(g);
        lantern(g);
        for (const each of CUPS.filter(([, y]) => y > -4)) cup(g, each);
        for (const [x, y, turn] of [[-24, -1, 0.3], [20, -8, -0.4], [88, -1.4, 0.2], [112, -7.6, -0.2]] as const) petal(g, x, y, turn, 4, 0.5);
        shoes(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        const breath = Math.sin(beat * 15);
        behind(g, () => crowns(g, beat, TREES));
        shed(g, LANTERN, -13, 44, 0.5 + 0.02 * breath);

        // So early! The head goes down, once, twice, and up again with a start. Nobody has seen it, for there is nobody.
        const nods = 0.45 * between(s, 2.8, 4.2, 0.9) + between(s, 5, 7.7, 1.4);
        const starts = between(s, 7.8, 9.6, 0.2);
        const lifts = between(s, 10.8, 13.8, 0.8);
        const waves = between(s, 11, 13.6, 0.5);
        const sips = between(s, 15.2, 18.2, 0.5);
        const drinks = between(s, 16, 17.4, 0.5);
        corner(g, lifts, Math.sin(s * 9));
        const looks = mix(mix(mix([-0.9, 0.35], [0.1, 1], Math.min(1, nods)), [Math.sin((s - 7.8) * 3.4), -0.2], starts), [-1, 0.2], lifts);
        at(g, KEEPER, -1.4, 0, 1, () => keeper(g, {
          nods: Math.min(1, nods), gaze: mix(looks, [0.3, 0.2], sips),
          open: blinks(t, 14.6) * (1 - Math.min(1, 1.3 * nods)), says: 0.7 * lifts, brows: 1.4 * starts + lifts, laughs: 0.3 * between(s, 17.8, 21, 0.5) + 0.3 * (1 - smooth((s - 1) / 1)),
          waves, sips, drinks, flutters: 2 * Math.sin(s * 6), breath,
        }));
      },
    },
  };
};
