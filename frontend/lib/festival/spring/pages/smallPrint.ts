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

/** Where whoever reads sits, the boot that is put forward, and how high its shaft is. */
const [READER, BOOT, SHAFT] = [58, 20, -17];
/** One round: twice the packet has to go farther away, and once there is something in the boot. */
const [ROUND, FEELS] = [20, 12.6];
/** So many seeds are on their way down, and so long one takes. */
const [SEEDS, FALLS] = [9, 0.72];
/** How long each half of the two arms is: the one is held out as far as it goes, the other one is bent and seen from the front. */
const ARMS = { far: 15.6, near: 11 };
/** The cherry tree beside the farm. */
const TREES: readonly FarTree[] = [[-172, 0.86]];
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Wiki: how deep, how far apart, and when? It is all on the packet, and very small. The arms are not long enough, the spectacles hang on their cord, and the seeds have found their own place. */
export const smallPrint: MakeOwnPage = (look) => {
  const { garden, pick, warm } = mossGarden(look);
  const { skins, head, arm } = people(pick);
  const lamp = lamplight(look, warm);
  const far = farAway(look, { day: [108, 126, 116], night: [160, 180, 168] });
  const { pale, near, window, behind } = far;
  const { trunks, crowns } = inJapan(look, far);
  const [rubber, rubberDark] = [pick("#e2b23f", "#c09a45"), pick("#c69228", "#a07f38")];
  const seedInk = pick("#8a5f3a", "#c39a6a");
  const q = seeded(3);
  const strays = Array.from({ length: SEEDS }, () => [q() - 0.5, q()] as const);

  /** The vegetable garden with beds in rows, and the farm under its high roof of straw, that comes down almost to the ground. */
  const beds = (g: Pen) => {
    trunks(g, TREES);
    fill(g, pale, "M-272 0 V-16 L-240 -62 L-208 -16 V0 Z");
    fill(g, near, "M-283 -8 L-241.6 -70 Q-240 -72 -238.4 -70 L-197 -8 L-205 -6 L-240 -58 L-275 -6 Z M-247 -36 h14 v9 h-14 Z M-262 -14 h12 v14 h-12 Z M-240 -13 h24 v8 h-24 Z M-268 -20 h56 v2 h-56 Z");
    if (lamp.burns) fill(g, window(warm, 0.42), "M-240 -13 h24 v8 h-24 Z");
    line(g, pale, 1, "M-240 -36 v9 M-232 -13 v8 M-224 -13 v8");
    for (const [x, w] of [[-76, 34], [142, 44], [196, 40]] as const) {
      fill(g, near, `M${x} 0 q2 -4.4 6 -4.4 h${w - 12} q4 0 6 4.4 Z`);
      for (let i = 1; i * 9 < w - 4; i++) line(g, near, 1.3, `M${x + i * 9} -4 v-4 M${x + i * 9} -5 l-3.4 -4 M${x + i * 9} -5 l3.4 -4`);
    }
  };
  /** The scarecrow, whose sleeves are the only ones here that have nothing to do. */
  const scarecrow = (g: Pen, beat: number) => at(g, -106, 0, 0.012 * Math.sin(beat * 7), 1, () => {
    line(g, near, 2.4, "M0 0 V-52 M-20 -39 H20");
    fill(g, pale, "M-8 -42 H8 L11 -14 H-11 Z");
    oval(g, pale, 0, -50, 5.6, 6);
    fill(g, near, "M-12 -53 q12 -4 24 0 q-12 3 -24 0 Z M-7 -54 L-4 -63 H4 L7 -54 Z");
    for (const side of [-1, 1]) at(g, side * 9, -40, side * (0.2 + 0.14 * Math.sin(beat * 9 + side)), 1, () => fill(g, near, `M0 -2.4 H${side * 13} L${side * 14.4} 8 L${side * 8} 6 L0 4 Z`));
  });

  /** The bed where the seeds should have gone: a string between two pegs, and the furrow under it. */
  const furrow = (g: Pen) => {
    fill(g, pick("#a5816a", "#6a5549"), "M-66 1 q3 -7 10 -7 q6 -2 14 0 q8 -2 16 0 q7 0 10 7 Z");
    fill(g, pick("#8d6b57", "#574439"), "M-58 -3 q18 -3.4 36 0 q-18 2.4 -36 0 Z");
    line(g, pick("#c9b193", "#8d7b69"), 2.2, "M-70 1 V-13 M-9 1 V-13");
    line(g, pick("#d8584c", "#b84c44"), 0.9, "M-70 -11 Q-40 -9.4 -9 -11");
  };
  /** A boot a good deal wider than the leg in it. */
  const boot = (g: Pen, x: number, lifts: number, isNear: boolean) => at(g, x, -lifts, 0, 1, () => {
    const ink = isNear ? rubber : rubberDark;
    fill(g, ink, `M-8 ${SHAFT} L-6.4 -7 C-10 -6.6 -14.6 -5.4 -15 -1.6 V1 H6.8 L8 ${SHAFT} Z`);
    fill(g, isNear ? rubberDark : pick("#a87820", "#8b6f38"), "M-15.2 -.8 H7 V1.2 H-15.2 Z");
  });
  const box = (g: Pen) => {
    fill(g, pick("#b98a5e", "#8b6b4d"), `M${READER - 10} 1 V-19 H${READER + 15} V1 Z`);
    line(g, pick("#9c7049", "#74583f"), 1.4, `M${READER - 10} -12.6 H${READER + 15} M${READER - 10} -6 H${READER + 15}`);
  };
  /** The packet from its front, with what will come of it one day. Its lower left corner, at 0, 0, has a hole. */
  const packet = (g: Pen) => {
    fill(g, pick("#fff7e6", "#ddd2bf"), "M0 0 L2.4 -4 V-29 H26 V0 Z");
    fill(g, pick("#7fae62", "#6b9155"), "M2.4 -29 H26 V-24.6 H2.4 Z");
    // A long white radish.
    fill(g, pick("#f7c9d4", "#d3a3b0"), "M5.6 -24.6 H23 V-3 H5.6 Z");
    fill(g, pick("#ffffff", "#f0ece4"), "M10.4 -15.6 C10.2 -18.4 18.2 -18.4 18 -15.6 C17.8 -9 16.4 -6 14.4 -3.4 C12.2 -6 10.6 -9 10.4 -15.6 Z");
    fill(g, pick("#c5dba0", "#a3b985"), "M10.4 -15.4 C10.2 -18.4 18.2 -18.4 18 -15.4 Q14.2 -13.6 10.4 -15.4 Z");
    line(g, pick("#5f9a4a", "#558546"), 1.8, "M14.2 -17 V-22.4 M14.2 -17 L9.6 -21.6 M14.2 -17 L18.8 -21.6");
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => beds(g));
        garden(g);
        furrow(g);
        box(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => {
          crowns(g, beat, TREES);
          scarecrow(g, beat);
        });
        const breath = Math.sin(beat * 15);
        // Farther away. Still farther. And then: what is that in the boot?
        const far = 0.5 * between(s, 3.4, 11.6, 0.8) + 0.5 * between(s, 7.6, 11.6, 0.8);
        const feels = between(s, FEELS, 17, 0.5);
        const shakes = between(s, FEELS + 1.2, FEELS + 3, 0.3);
        const lifts = 4 * shakes + 1.4 * shakes * Math.sin(s * 22);
        const lean = 0.05 + 0.03 * far + 0.012 * breath;

        const corner: Place = [BOOT + 3 - 2.6 * far + 0.5 * breath, -43 - 2 * far];
        // The seeds do not stop, whatever happens up there.
        const isRunning = 1 - shakes;
        strays.forEach(([aside, size], i) => {
          const k = ((beat / TAU) * (60 / FALLS) + i / SEEDS + aside * 0.05) % 1;
          if (isRunning < 0.5) return;
          const y = corner[1] + (SHAFT - 1 - corner[1]) * k * k;
          oval(g, seedInk, corner[0] + (BOOT - 4 - corner[0]) * k + aside * 3.4 * k, y, 1 + 0.25 * size, 1.3 + 0.3 * size, aside * 3);
        });

        // The lamp on the forehead goes where the eyes go: to the print, and then into the boot.
        lamp.shed(g, ...mix([corner[0] + 13, corner[1] - 15], [BOOT - 2, SHAFT], feels), 34 - 6 * feels, 0.46);

        line(g, pick("#4c5f86", "#53648a"), 7.4, `M${READER - 2} -21 L${BOOT + 19} -25 L${BOOT + 17} ${SHAFT + 4}`);
        boot(g, BOOT + 15, 0, false);
        oval(g, pick("#7d5c1e", "#5f4b22"), BOOT, SHAFT - lifts, 8, 2.4);
        // What has gathered there.
        oval(g, seedInk, BOOT - 3.6, SHAFT - lifts - 0.2, 3.6, 1.5);
        line(g, pick("#5b6f98", "#5f7299"), 7.8, `M${READER - 1} -21.6 L${BOOT + 5} ${-27 - lifts * 0.8} L${BOOT + 3} ${SHAFT + 2 - lifts}`);
        boot(g, BOOT, lifts, true);
        line(g, pick("#efc760", "#d3ae5a"), 1.5, `M${BOOT - 8} ${SHAFT - lifts} a8 2.4 0 0 0 16 0`);

        at(g, READER, -20, lean, 1, () => at(g, 0, 20, 0, 1, () => {
          const turned = ([x, y]: Place): Place => [(x - READER) * Math.cos(lean) + (y + 20) * Math.sin(lean), -20 - (x - READER) * Math.sin(lean) + (y + 20) * Math.cos(lean)];
          const [left, right] = [turned([corner[0] + 7, corner[1] - 4]), turned([corner[0] + 25, corner[1] - 5])];
          arm(g, pick("#5a8f8a", "#4f7e7a"), 5.8, skins.tan, [-3, -43], elbow([-3, -43], left, ARMS.far, [0, 1]), left);
          const [shirt, shirtDark] = [pick("#74aca6", "#62938e"), pick("#5a8f8a", "#4f7e7a")];
          fill(g, shirt, `M-10.4 -18 C${-11.6 - breath * 0.4} -29 -10 -42 -4 -45.6 H4 C10 -42 ${11.6 + breath * 0.4} -29 10.4 -18 Q0 -15.4 -10.4 -18 Z`);
          fill(g, pick("#f0e2cc", "#c3b7a5"), "M-9.8 -17 C-10.6 -26 -9 -34 -6.6 -38 H4 C6 -34 7 -26 6.6 -17 Q-1 -14 -9.8 -17 Z");
          line(g, pick("#f0e2cc", "#c3b7a5"), 1.6, "M-6 -38 L-2.6 -45.6 M3.4 -38 L4 -45");
          fill(g, pick("#e2d0b4", "#aea18e"), "M-9.6 -25 H1 V-18 Q-4 -16.4 -9.6 -18 Z");
          line(g, shirtDark, 1, "M4 -42 Q8 -32 7.6 -18");
          // There they are.
          line(g, pick("#8d4f5e", "#7f4c5a"), 1, "M-4.4 -45 Q-9.6 -38 -8.2 -32.4 M3 -45 Q3.6 -38 .6 -32.4 M-8.6 -31 a2.4 2.2 0 1 0 4.8 0 a2.4 2.2 0 1 0 -4.8 0 M-2.8 -31 a2.4 2.2 0 1 0 4.8 0 a2.4 2.2 0 1 0 -4.8 0 M-3.8 -31.4 h1");
          at(g, -1, -47, -0.06 - 0.1 * far + 0.16 * feels, 1, () => {
            const gaze: Place = [-0.95, 0.15 + 0.85 * feels];
            head(g, { skin: skins.tan, hair: "bun", ink: pick("#d8d5d6", "#b5b2b6") }, { gaze, open: blinks(t, 5.8) * (1 - 0.45 * far) * (1 + 0.1 * feels), says: 0.8 * between(s, FEELS + 0.3, FEELS + 1.3, 0.3), brows: 0.8 * far + 1.2 * feels });
            line(g, pick("#c3594c", "#a64f45"), 1.8, "M-8.2 -15.6 Q0 -18.4 9 -14.6");
            fill(g, pick("#5f5560", "#6b616c"), "M-11 -18 h3.6 v4.6 h-3.6 Z");
            fill(g, lamp.burns ? pick("#ffcf74", "#fff0c8") : "#f4ecdd", "M-12.4 -18.4 h1.8 v5.4 h-1.8 Z");
          });
          arm(g, shirt, 6.2, skins.tan, [-5, -41], elbow([-5, -41], right, ARMS.near, [-0.2, 1]), right);
        }));
        at(g, corner[0], corner[1], 0.06 * Math.sin(beat * 15) * 0.4 - 0.05, 1, () => packet(g));
        for (const [x, y] of [[4, -4], [24.6, -7]] as const) oval(g, skins.tan.skin, corner[0] + x, corner[1] + y, 2.4, 2.9);
      },
    },
  };
};
