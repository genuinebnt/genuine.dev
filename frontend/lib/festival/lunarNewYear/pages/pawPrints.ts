import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { quietCourt } from "./quietCourt";
import { shapesOf } from "./signs";

/** The middle of the paper on the floor, how far it is to its corners, and how flat it looks from here. */
const [PAPER, LIES, WIDE, FLAT] = [36, -21, 45, 0.44];
const [CAT, SITS] = [106, -11];
/** Where the lamp stands, and where the light falls out of it. */
const [LAMP, SHINES] = [84, [66, -64]] as const;
/** The window of the study with its lattice: its middle, and how far it is to its eight sides. */
const [WINDOW, UP, HALF] = [-116, -58, 33];
/** Where it has walked: from the ink, over the corner of the paper, to where it sits now. */
const WALKED = [[4, -5, 0.1], [21, -6.6, -0.1], [39, -4.6, 0.1], [57, -6.4, 0.1], [76, -8.6, -0.1]] as const;
const ROUND = 20;
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Glossary: the sign for good fortune, freshly written, lies on the floor to dry. Somebody has walked across it. The cat has seen nothing. */
export const pawPrints: MakeOwnPage = (look) => {
  const { court, pick, dark, dye, red, gold, glass, shed, wood } = quietCourt(look);
  const { pale, near, hint, dusk, behind } = farAway(look, { day: [126, 108, 92], night: [176, 164, 166] });
  const ink = pick("#2b2228", "#1a1419");

  const eight = (r: number) => {
    const k = r * 0.44;
    return `M${-k} ${-r} H${k} L${r} ${-k} V${k} L${k} ${r} H${-k} L${-r} ${k} V${-k} Z`;
  };
  /** One frame within another, and short bars between them: a lattice step by step, as it is in the windows of such rooms. */
  const lattice = (g: Pen) => at(g, WINDOW, UP, 0, 1, () => {
    line(g, near, 3.4, eight(HALF));
    line(g, near, 1.3, `M-10 -8 H10 V8 H-10 Z M-19 -17 H19 V17 H-19 Z M0 -8 V${-HALF} M0 8 V${HALF} M-10 0 H${-HALF} M10 0 H${HALF} M-10 -8 V-17 M10 -8 V-17 M-10 8 V17 M10 8 V17 M-19 -8 H${-HALF + 1} M19 -8 H${HALF - 1} M-19 8 H${-HALF + 1} M19 8 H${HALF - 1} M-9 -17 V${-HALF} M9 -17 V${-HALF} M-9 17 V${HALF} M9 17 V${HALF}`);
  });
  /** A picture on a scroll: hills, and nothing but paper between them. */
  const scroll = (g: Pen) => at(g, -192, -88, 0, 1, () => {
    fill(g, pale, "M-16 0 H16 V64 H-16 Z");
    line(g, near, 2.4, "M-18 0 H18 M-19 64 H19");
    line(g, near, 0.8, "M-8 0 L0 -5 L8 0");
    fill(g, near, "M-12 34 L-6 18 L-2 24 L4 11 L12 34 Z M-12 50 Q-4 44 4 47 T12 46 V52 H-12 Z");
  });
  /** The table where one writes, its ends turned up; on it the brushes hang in their stand, and the papers stand in rolls beside it. */
  const table = (g: Pen) => at(g, -56, 0, 0, 1, () => {
    fill(g, near, "M-34 -30 q-3 -.6 -4 -4 q3 1.6 7 1.4 H31 q4 .2 7 -1.4 q-1 3.4 -4 4 Z M-28 -30 h4 V0 h-4 Z M24 -30 h4 V0 h-4 Z");
    line(g, near, 1.2, "M-24 -24 H24 M-24 -24 q0 4 -4 4 M24 -24 q0 4 4 4");
    line(g, near, 1.6, "M-22 -33 V-62 M2 -33 V-62 M-25 -62 q2 -2.4 5 0 H0 q3 -2.4 5 0 M-24 -33.4 H4");
    for (const [i, long] of [13, 17, 11].entries()) {
      line(g, near, 1.3, `M${-16 + i * 6} -60 v${long}`);
      fill(g, near, `M${-17.6 + i * 6} ${-60 + long} h3.2 q.4 3.4 -1.6 6 q-2 -2.6 -1.6 -6 Z`);
    }
    fill(g, near, "M9 -33 h19 v-3.4 h-19 Z M11 -37 h16 v-3.2 h-16 Z");
  });
  /** The wind in the plum tree outside. */
  const outside = (g: Pen, sways: number) => at(g, WINDOW, UP, 0, 1, () => {
    g.save();
    g.clip(new Path2D(eight(HALF - 1.6)));
    at(g, 40, 22, sways, 1, () => {
      line(g, pale, 3.6, "M0 0 C-18 -8 -26 -6 -44 -20");
      line(g, pale, 2.2, "M-20 -8 C-26 -18 -30 -24 -28 -40 M-36 -14 C-46 -14 -52 -10 -62 -8 M-28 -26 L-40 -36 M-44 -20 L-58 -30");
      for (const [x, y] of [[-28, -40], [-40, -36], [-29, -27], [-62, -8], [-50, -11], [-58, -30], [-47, -22], [-14, -7]] as const) oval(g, hint([214, 74, 104], 0.3), x, y, 2.6);
    });
    g.restore();
  });

  const print = (g: Pen, x: number, y: number, turn: number) => at(g, x, y, 0, 1, () => {
    g.scale(1, 0.62);
    at(g, 0, 0, 1.4 + turn, 1.75, () => {
      oval(g, ink, 0, 0.8, 2.3, 1.9);
      for (const [dx, dy] of [[-2.5, -1.6], [0, -2.9], [2.5, -1.6]] as const) oval(g, ink, dx, dy, 0.95, 1.2);
    });
  });
  const floor = (g: Pen) => {
    // A mat of felt, the paper on it, and the ink stone with its brush.
    fill(g, pick("#c9d0da", "#424b60"), "M-34 1 L-8 -43 H118 L144 1 Z");
    line(g, pick("#b4bdca", "#525c73"), 1.2, "M-28 -2.4 L-5 -40.6 H115 L138 -2.4");
    at(g, PAPER, LIES, 0, 1, () => {
      g.scale(1, FLAT);
      fill(g, pick("rgba(60,50,70,.16)", "rgba(6,8,14,.3)"), `M1 ${-WIDE + 5} L${WIDE + 2} 5 L1 ${WIDE + 5} L${-WIDE} 5 Z`);
      fill(g, dye(red), `M0 ${-WIDE} L${WIDE} 0 L0 ${WIDE} L${-WIDE} 0 Z`);
      line(g, dye(gold), 1, `M0 ${-WIDE + 5} L${WIDE - 5} 0 L0 ${WIDE - 5} L${-WIDE + 5} 0 Z`);
      at(g, 0, 0, 0, 0.42, () => {
        for (const shape of shapesOf("luck")) fill(g, ink, shape);
      });
    });
    for (const [x, y, turn] of WALKED) print(g, x, y, turn);
    fill(g, pick("#5a5a66", "#5b5d70"), "M-22 -5 L-17.4 -13.4 H-2.6 L-2 -5 Q-12 -2.4 -22 -5 Z");
    oval(g, ink, -11.6, -9, 6.4, 2.7);
    line(g, wood, 1.9, "M-9 -30 L6 -37.4");
    fill(g, ink, "M-8 -31.6 L-15 -27 L-7 -29 Z");
  };
  /** The lamp of whoever writes here, on two thick books. */
  const deskLamp = (g: Pen) => {
    const [x, y] = SHINES;
    fill(g, pick("#7d8fa8", "#61708a"), `M${LAMP - 11} -41 h22 v4.6 h-22 Z`);
    fill(g, pick("#b98a5e", "#8b6b4d"), `M${LAMP - 9} -45.6 h19 v4.6 h-19 Z`);
    const metal = pick("#4f7a72", "#4d736c");
    fill(g, metal, `M${LAMP - 7} -45.6 q0 -3 7 -3 q7 0 7 3 Z`);
    line(g, metal, 1.8, `M${LAMP} -47 L${LAMP + 4} -66 L${x + 6} ${y - 14}`);
    at(g, x, y, 0.42, 1, () => {
      fill(g, glass("#efe6da", "#ffe7b4"), "M-8.6 -1 Q0 5.4 8.6 -1 Z");
      fill(g, metal, "M-10 0 C-9 -8 -5 -12 -2.6 -15 H2.6 C5 -12 9 -8 10 0 Z");
    });
  };
  /** The cat, 47 high, a red ribbon with a bell on its neck. `gaze` is where its face goes, `sees` its eyes alone; `hides` is how far the white paw lies over the black one. */
  const cat = (g: Pen, gaze: readonly [number, number], sees: readonly [number, number], hides: number, ear: number, sways: number, breath: number, open: number) => {
    const [fur, stripe, white] = [pick("#e79a4b", "#cf8c48"), pick("#c9772c", "#b0702f"), pick("#fff8ec", "#eadfce")];
    line(g, fur, 5, `M11 -4 C24 -2 32 -8 ${29 + 2 * sways} -18 C${28 + 3 * sways} -24 ${32 + 4 * sways} -27 ${35 + 5 * sways} -27`);
    line(g, stripe, 5, `M${35 + 5 * sways} -27 l-1.4 .1`);
    fill(g, fur, `M-10 -1 C${-14 - breath * 0.4} -14 -9 -26 -2 -29 H5 C13 -25 ${17 + breath * 0.5} -12 15 -4 C14 0 10 1 6 1 H-6 Z`);
    line(g, stripe, 1.8, "M14.4 -12 q-4 -.6 -6.4 1.6 M12.6 -18.6 q-3.6 -.6 -5.6 1.2");
    fill(g, white, "M-6.6 -6 C-8 -16 -5 -24 0 -26 C5 -23 6 -15 4.6 -6 Z");
    line(g, white, 5, "M-4.4 -9 V-2 M3.6 -9 V-2");
    // The paw that was in the ink, and the other one, which would rather nobody saw it.
    line(g, ink, 5, "M-4.4 -4.6 V-2");
    line(g, white, 5, `M${3.6 - 4 * hides} -5 L${3.4 - 7.6 * hides} ${-1.2 - 1.9 * hides - 5 * Math.sin(hides * Math.PI)}`);
    at(g, 0, -28, 0.05 * gaze[0], 1, () => {
      const x = gaze[0] * 2.4;
      const y = gaze[1] * 1.8;
      for (const side of [-1, 1]) at(g, side * 6.6 - x * 0.3, -14, side * 0.2 + (side > 0 ? 0.3 * ear : 0), 1, () => {
        fill(g, fur, "M-4.6 2 L0 -8.6 L4.8 2 Z");
        fill(g, pick("#f3b9a4", "#d79f8c"), "M-2 1 L0 -4.8 L2.2 1 Z");
      });
      fill(g, fur, "M-12.4 -7 C-12.8 -15 -6.6 -18 0 -18 C6.6 -18 12.8 -15 12.4 -7 C12 .4 6 3 0 3 C-6 3 -12 .4 -12.4 -7 Z");
      line(g, stripe, 1.6, `M${x * 0.6} -17 V-13.6 M${x * 0.6 - 3.4} -16.6 L${x * 0.6 - 3} -14 M${x * 0.6 + 3.4} -16.6 L${x * 0.6 + 3} -14 M-12 -7.6 l2.6 .4 M12 -7.6 l-2.6 .4`);
      line(g, dye(red), 2.6, "M-7 2.6 Q0 6 7 2.6");
      oval(g, dye(gold), 0.4, 5.4, 1.9);
      at(g, x, y, 0, 1, () => {
        fill(g, white, "M-5 -3.6 C-5 -7 -1.4 -6.6 0 -5 C1.4 -6.6 5 -7 5 -3.6 C5 -.4 2.4 1.4 0 1.4 C-2.4 1.4 -5 -.4 -5 -3.6 Z");
        fill(g, pick("#d8736a", "#c4685f"), "M-1.3 -5.4 H1.3 L0 -3.9 Z");
        line(g, dark, 0.8, "M0 -3.9 V-2.8 M-2.4 -2.6 Q-1.2 -1.2 0 -2.8 Q1.2 -1.2 2.4 -2.6");
        for (const eye of [-5, 5]) oval(g, white, eye, -8.4, 2.7, 2.8 * Math.max(0.12, open));
        eyes(g, [[-5 + sees[0], -8.4 + sees[1]], [5 + sees[0], -8.4 + sees[1]]], 1.75, open, dark);
        line(g, pick("rgba(90,70,70,.5)", "rgba(250,240,230,.5)"), 0.5, "M-6 -3.4 L-13 -4.6 M-6 -2 L-12.6 -1 M6 -3.4 L13 -4.6 M6 -2 L12.6 -1");
      });
    });
  };

  return {
    isInside: true,
    beside: {
      view: (g) => {
        behind(g, () => {
          at(g, WINDOW, UP, 0, 1, () => dusk(g, eight(HALF), [-HALF, HALF]));
          scroll(g);
          table(g);
        });
        court(g, { end: "open" });
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        behind(g, () => {
          outside(g, 0.05 * Math.sin(beat * 7) + 0.02 * Math.sin(beat * 17));
          lattice(g);
        });
        floor(g);
        if (look.light) shed(g, ...SHINES, 17, 0.9);
        else shed(g, SHINES[0] - 8, -45, 48, 0.54);
        deskLamp(g);
        // It looks at the ceiling. Does one see anything? It looks at us. Then one paw goes over the other.
        const peeks = between(s, 6, 8.4, 0.3);
        const us = between(s, 8.8, 12.6, 0.4);
        const hides = between(s, 10.4, 17.6, 0.9);
        const gaze = [-0.9 + 0.9 * us + 0.1 * Math.sin(beat * 5), -1 + 1.1 * us + 0.4 * peeks] as const;
        const sees = [-0.5 * (1 - us) - 0.4 * peeks, -0.6 * (1 - us) + 1.7 * peeks] as const;
        at(g, CAT, SITS, 0, 1.12, () => cat(g, gaze, sees, hides, between(s, 3.4, 3.7, 0.12) + between(s, 14, 14.3, 0.12), Math.sin(beat * 11) + 0.4 * Math.sin(beat * 24), Math.sin(beat * 14), Math.min(blinks(t, 9.9), 1 - 0.85 * between(s, 14.6, 15.6, 0.4))));
      },
    },
  };
};
