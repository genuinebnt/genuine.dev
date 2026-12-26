import { branches, type Pt } from "../../branches";
import type { MakeOwnPage } from "../../costume";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, momentOf } from "../../small";
import { quietWood } from "./quietWood";

const [HE, RAKE, TREE] = [26, 48, 126];
/** The boughs of the bare tree: a way through some points, thick at its foot and thin at its end. */
const BOUGHS: readonly (readonly [way: readonly Pt[], foot: number, end: number])[] = [
  [[[0, 1], [-2, -22], [1, -44]], 8.4, 5.6],
  [[[1, -42], [-14, -58], [-20, -80]], 4.6, 1.2],
  [[[1, -42], [12, -60], [10, -86]], 4.2, 1.1],
  [[[0, -34], [-18, -44], [-42, -50], [-52, -60]], 4, 1.1],
  [[[7, -54], [24, -62], [34, -76]], 2.8, 0.9],
  [[[-15, -62], [-30, -70], [-34, -80]], 2.4, 0.8],
];
/** Every twenty seconds one of its last leaves comes down: it comes loose, it lies there, he sees it, and while he shuts his eyes the wind picks it up and hangs it on its twig again. He opens one eye, and all is well. */
const [LETS_GO, DOWN, SEES, LIFTS, HANGS, PEEPS] = [0.4, 6.8, 8.2, 13.6, 18.2, 18.5];
/** The lit window of his hut. */
const WINDOW = { x: -6, y: -32 };
/** How long each half of an arm is. */
const ARM = 13.4;
/** At the beginning it is halfway down. */
const BEGINS = 3.6;
/** The twigs from which they come. The rest of them stay. */
const FALLING: readonly Pt[] = [[-51, -60], [-34, -80], [-20, -82]];
const KEPT: readonly Pt[] = [[11, -87], [35, -77]];

/** Changelog: the lawn is raked, every leaf of it. He leans on his rake and is content. Behind him one more comes down. */
export const oneMoreLeaf: MakeOwnPage = (look) => {
  const { light, tone, ground, shine, glass, sleeve, maple, pick, ink, pale, near, behind, wood, woodDark, skinOf, hairOf, face, warmEdge } = quietWood(look);
  const { limb } = branches(look);
  const own = skinOf("brown");
  const hair = hairOf([92, 82, 88]);
  const bark = tone(light ? 0.62 : 0.56, light ? [120, 96, 84] : [150, 126, 112]);
  const [shirt, shirtNear, shirtFar, shirtDark, trousers, boots] = [ink(0.92, 0.66, [204, 108, 60]), ink(0.94, 0.74, [226, 136, 80]), ink(0.92, 0.58, [178, 88, 50]), ink(0.92, 0.46, [130, 58, 34]), ink(0.84, 0.54, [92, 102, 134]), ink(0.86, 0.5, [96, 74, 66])];
  const [tub, tubDark] = [ink(0.84, 0.6, [96, 136, 104]), ink(0.86, 0.48, [66, 100, 78])];
  const inks = [ink(0.94, 0.78, [206, 74, 48]), ink(0.94, 0.8, [232, 160, 58]), ink(0.9, 0.72, [186, 118, 62])];

  /** The barrow, heaped with what lay on the lawn an hour ago. */
  const barrow = (g: Pen) => {
    line(g, wood, 2.4, "M26 -16L-22 -9M20 -14L24 1");
    oval(g, boots, -22, -7, 7.4);
    oval(g, tub, -22, -7, 3);
    const q = seeded(12);
    for (let i = 0; i < 54; i++) {
      const x = (q() + q() - 1) * 24;
      const high = 13 * Math.cos((x / 25) * 1.5);
      maple(g, x + 1, -22 - q() * Math.max(0, high), q() * TAU, 9 + q() * 3, inks[i % 3], 0.8);
    }
    fill(g, tub, "M-27 -23H28L18 -7H-13Z");
    line(g, tubDark, 2, "M-28 -23H29");
  };
  /** His hut, with the pipe of its stove: he has left the lamp on in there. */
  const hut = (g: Pen) => {
    const [wall, edge] = [ink(0.3, 0.42, [168, 146, 118]), ink(0.42, 0.5, [134, 112, 92])];
    fill(g, edge, "M-53 -56V-69H-48V-54ZM-55 -71H-46V-68.4H-55Z");
    fill(g, wall, "M-64 0V-42H6V0Z");
    line(g, edge, 0.6, "M-52 -40V0M-40 -40V0M-28 -40V0M-16.6 -26V0M-5 -26V0");
    fill(g, edge, "M-70 -40L-58 -59H0L12 -40Z");
    fill(g, glass(tone(0.2, [150, 168, 186]), "#ffd98e"), `M${WINDOW.x - 8} ${WINDOW.y - 5}h16v11h-16Z`);
    line(g, edge, 1.4, `M${WINDOW.x - 8} ${WINDOW.y - 5}h16v11h-16ZM${WINDOW.x} ${WINDOW.y - 5}v11`);
  };
  const rake = (g: Pen) => {
    line(g, wood, 2.4, "M0 -46V-3");
    line(g, woodDark, 2.2, "M-12 -3.4H12");
    line(g, woodDark, 1.6, "M-11 -3V1M-6.6 -3V1M-2.2 -3V1M2.2 -3V1M6.6 -3V1M11 -3V1");
  };

  return {
    // Only one leaf comes down here, or it would be no joke.
    nothingFalls: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          // The other gardens, with a hut in one of them.
          fill(g, pale, "M-330 0V-12Q-220 -20 -120 -14Q0 -8 230 -11V0Z");
          fill(g, near, "M-226 -12V-34H-230L-209 -48L-188 -34H-192V-12Z");
          fill(g, pale, "M-214 -12V-27H-204V-12Z");
          line(g, near, 1.4, "M-150 -14V-36M-140 -14V-33M-130 -14V-36M-120 -14V-33M-152 -26H-117M186 -10V-30M198 -10V-27M184 -20H200");
        });
        ground(g, light ? [150, 178, 112] : [70, 88, 58]);
        const q = seeded(5);
        at(g, TREE, 0, 0, 1, () => {
          for (const [way, foot, end] of BOUGHS) limb(g, [...way], foot, end, bark, q);
          KEPT.forEach(([x, y], i) => maple(g, x, y + 3, 2.6 + i, 11, inks[i % 3], 0.85));
        });
        hut(g);
        shine(g, WINDOW.x, WINDOW.y, 54);
        at(g, -46, 0, 0, 1, () => barrow(g));
      },
      moves: (g, seconds) => {
        const t = (seconds + BEGINS) % 60;
        const [since, which] = [t % 20, Math.floor(t / 20)];
        const often = (times: number, late = 0) => Math.sin((seconds / 60) * TAU * times + late);
        behind(g, () => {
          // Somebody over there flies a kite.
          const [x, y] = [-146 + 9 * often(2) + 3 * often(7), -76 + 5 * often(3, 1)];
          line(g, near, 0.7, `M${x} ${y + 6}Q${x - 6} ${y + 34} -209 -48`);
          line(g, near, 1, `M${x} ${y + 7}q${3 * often(23)} 6 ${-2 + 2 * often(23, 1)} 13`);
          at(g, x, y, 0.3 + 0.12 * often(9), 1.2, () => fill(g, near, "M0 -8L5.4 -2L0 7L-5.4 -2Z"));
        });
        // One of the last ones: it swings to and fro on its way down, and always turns its back when it comes about.
        const [fx, fy] = FALLING[which];
        const [fromX, fromY] = [TREE + fx, fy + 4];
        const k = Math.min(1, Math.max(0, (since - LETS_GO) / (DOWN - LETS_GO)));
        const swing = Math.sin(k * 14) * Math.sin(k * Math.PI);
        // The wind takes it round once in a wide bow, and higher and higher.
        const back = smooth((since - LIFTS) / (HANGS - LIFTS));
        const bow = Math.sin(back * Math.PI);
        const [x, y] = [fromX - 4 * k * (1 - back) + 17 * swing - 24 * bow * Math.sin(back * TAU), fromY + (-3 - fromY) * k ** 0.86 * (1 - back) - 4 * swing ** 2];
        const flat = 0.98 - 0.38 * k * (1 - back) - 0.3 * Math.sin(k * 14) ** 2 * Math.sin(k * Math.PI) - 0.5 * bow * Math.sin(back * 9) ** 2;
        FALLING.forEach(([lx, ly], i) => {
          const sways = 0.08 * often(17, i) * (i === which ? smooth((since - HANGS) / 0.8) + 1 - smooth(since / LETS_GO) : 1);
          if (i === which && since > LETS_GO && since < HANGS) maple(g, x, y, 2.4 + 1.1 * swing + TAU * back, 14, inks[i], flat);
          else at(g, TREE + lx, ly, sways, 1, () => maple(g, 0, 4, 2.4, 14, inks[i], 0.98));
        });
        const sees = momentOf(since, [SEES], 2.4, 0.4);
        const notAtAll = momentOf(since, [SEES + 2.8], 1.5, 0.3);
        const peeps = momentOf(since, [PEEPS], 1.1, 0.2);
        const breath = 0.7 * often(14);
        at(g, HE, 0, 0, 1, () => {
          for (const [x, wide] of [[-6, 7.4], [5, 7.4]] as const) {
            line(g, trousers, wide, `M${x} -22L${x - (x < 0 ? 1.4 : -1)} -5`);
            fill(g, boots, `M${x - 4.6} 1V-5H${x + 3.6}Q${x + 8} -4 ${x + 8} 1Z`);
          }
          fill(g, shirt, `M-12.6 -19C${-15 - breath} -30 -12 -43 -6 -46Q0 -48.6 6 -46C12 -43 ${15 + breath} -32 12.6 -19Q0 -15.8 -12.6 -19Z`);
          line(g, trousers, 2, "M-8 -45.4L-6 -31M7 -45.6L7.4 -31");
          fill(g, trousers, "M-10 -31Q0 -34 11.6 -31L12.6 -18.6Q0 -15.6 -12.6 -18.6Z");
        });
        at(g, RAKE, 1, -0.05, 1, () => rake(g));
        at(g, HE, 0, 0, 1, () => {
          // Both hands on the end of the rake, and the chin on both hands.
          for (const [shoulder, hand, colour, edge] of [[[9, -41], [21.4, -44.4], shirtFar, shirtDark], [[-9, -40.4], [15.6, -43.6], shirtNear, shirtDark]] as const) sleeve(g, colour, edge, 6, `M${shoulder}L${elbow(shoulder, hand, ARM, [0.1, 1])}L${hand}`);
          oval(g, own.shade, 21.4, -46.4, 3.4, 2.8);
          oval(g, own.skin, 18, -46.2, 3.8, 2.9);
          line(g, own.shade, 0.7, "M18.6 -47.8q1.6 .4 2.4 1.6M17.4 -45.6q1.8 .2 3 1");
          at(g, 11.4, -55.4 - 0.4 * breath, 0.14 - 0.1 * sees, 1, () => {
            const turn = 0.45 + 0.5 * sees - 0.35 * notAtAll + 0.4 * peeps;
            const { x: mx, wide, mouth } = face(g, own, hair, { turn, down: 0.6 * sees, open: Math.max(sees, notAtAll, peeps) * blinks(t, 3), lift: 0.3 + 1.2 * sees + 0.7 * peeps, smile: 1.5 - 2 * sees - 0.9 * notAtAll, r: 1.6 });
            fill(g, hair, `M${mx - 3.4 * wide} ${mouth - 1.4}Q${mx} ${mouth - 3} ${mx + 3.4 * wide} ${mouth - 1.4}Q${mx} ${mouth - 0.9} ${mx - 3.4 * wide} ${mouth - 1.4}Z`);
            fill(g, hair, "M-9 1.4C-10 -3 -9 -6 -8 -7L-5.4 -5Q-7.6 -2 -7.4 2Z");
            // A straw hat that has seen many summers.
            fill(g, pick("#e6c98a", "#b39a6c"), "M-8.4 -4.4C-8.6 -14.6 8.6 -14.6 8.4 -4.4Z");
            line(g, shirtDark, 2, "M-8.2 -5.8Q0 -4.4 8.2 -5.8");
            fill(g, pick("#e6c98a", "#b39a6c"), "M-15.4 -3.4Q0 -8 15.4 -3.4Q14.4 -1.4 0 -4Q-14.4 -1.4 -15.4 -3.4Z");
            warmEdge(g, -1, 9.4, 9.4, 0);
          });
        });
      },
    },
  };
};
