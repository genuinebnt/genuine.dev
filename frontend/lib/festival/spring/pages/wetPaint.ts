import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, people, type Place } from "../../people";
import { blinks, eyes } from "../../small";
import { inJapan, type FarTree } from "./japan";
import { mossGarden } from "./mossGarden";

/** The sign in the grass, the bench from its left to its right end, whoever sat on it, and the machine for drinks. */
const [SIGN, LEFT, RIGHT, SITTER, MACHINE] = [-52, -16, 66, 92, 148];
/** Where on the bench the paint is missing now, in the middle. */
const SAT = 40;
/** The slats of the back, from above, and the front of the seat. */
const [SLATS, SEAT] = [[-47, -38.4, -29.8], -20];
/** What the three slats have left on the back, stroke by stroke: torn at both ends, with a gap where a fold was, and nowhere as far as the sides. */
const PRINTS = [[-42, -2.4], [-34.6, 3.6], [-27.2, -4]].map(([y, fold], n) =>
  [[-8, 7.4], [-6.6, 8.2], [-8.4, 6.6], [-7, 7.8]].map(([from, to], i) => {
    const gap = fold + 0.7 * Math.sin(n * 2 + i * 2.6);
    return `M${from + (n % 2 ? 0.8 * Math.sin(i * 3) : 0)} ${y + i * 1.3} H${gap - 1} M${gap + 1.3 + 0.5 * (i % 2)} ${y + i * 1.3} H${to - (n === 1 ? 0.9 * (i % 2) : 0)}`;
  }).join(" "));
/** The cherry trees round the pond. */
const TREES: readonly FarTree[] = [[-214, 0.8], [-276, 0.94], [212, 0.8]];
const ROUND = 20;
/** How long each half of an arm is. */
const ARM = 11.2;
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));

/** Glossary: what the sign meant that lies in the grass. The bench is green, and now so is something else. */
export const wetPaint: MakeOwnPage = (look) => {
  const { light } = look;
  const { garden, pick, warm, leaf } = mossGarden(look);
  const { shed, glass } = lamplight(look, warm);
  const { skins, arm, dark, mouthInk } = people(pick);
  const far = farAway(look, { day: [94, 126, 132], night: [146, 176, 184] });
  const { pale, near, hint, behind } = far;
  const { trunks, crowns, roof } = inJapan(look, far);
  const [paint, paintDark, paintLight] = [pick("#3fa06a", "#3b8a5f"), pick("#2f7f53", "#2e6d4b"), pick("#6dbf8e", "#5fa67d")];
  const [yellow, yellowDark] = [pick("#f7d26a", "#dcb95c"), pick("#b8862c", "#94713a")];
  const [timber, iron] = [pick("#d9b88e", "#a08a70"), pick("#4d5560", "#454c58")];
  const [suit, suitDark, suitLight] = [pick("#8d93a4", "#747a8c"), pick("#727889", "#5f6576"), pick("#a5abba", "#888ea0")];

  /** The pond of the park, with a small pavilion on the other bank. */
  const park = (g: Pen) => {
    trunks(g, TREES);
    fill(g, pale, "M-340 0 V-12 H240 V0 Z");
    fill(g, near, "M-340 -11 V-13.4 C-280 -17 -200 -16 -120 -12.6 V-11 Z");
    at(g, -154, -13, 0, 0.8, () => {
      roof(g, near, 0, -28, 25, 15, 0.12);
      fill(g, near, "M-17 0 V-28 h2.6 V0 Z M14.4 0 V-28 H17 V0 Z M-20 -2 H20 V0 H-20 Z M-15 -11 H15 v2 H-15 Z");
    });
  };
  /** One of the boats one can hire there: a swan, and two sit in it and pedal. */
  const swan = (g: Pen, beat: number, x: number, faces: number) => at(g, x, -3 + 0.5 * Math.sin(beat * 21), 0.02 * Math.sin(beat * 17), 1, () => {
    g.scale(faces, 1);
    const white = light ? "#eceff3" : hint([226, 230, 240], 0.34);
    line(g, near, 1.4, "M-7 -10 V-22 M9 -10 V-22 M-10 -22.6 H12");
    for (const seat of [-2, 6]) {
      oval(g, near, seat, -16.4, 2.4, 2.6);
      fill(g, near, `M${seat - 3} -7 q0 -7 3 -7 q3 0 3 7 Z`);
    }
    fill(g, white, "M-19 -14 C-16 -9 -13 -9 -8 -9 H12 C15 -9 16 -12 16 -18 C16 -26 25 -27 25 -21 C25 -18.6 22 -18 20.6 -19 C19 -14 22 -9 20 -4 C18 0 12 2 4 2 H-8 C-15 2 -20 -4 -19 -14 Z");
    line(g, near, 0.9, "M-14 -5 Q-4 -1 8 -5");
    fill(g, hint([232, 150, 70], 0.7), "M24.6 -22.4 L30 -20 L24.6 -19 Z");
    oval(g, near, 21.6, -21.6, 0.9);
    line(g, light ? "#fbfbfd" : near, 1.2, "M-30 2.4 H-21 M-41 1.4 h6");
  });

  const bench = (g: Pen) => {
    line(g, iron, 3, `M${LEFT + 9} 0 L${LEFT + 11} ${SEAT} L${LEFT + 9} -47 M${RIGHT - 9} 0 L${RIGHT - 11} ${SEAT} L${RIGHT - 9} -47 M${LEFT + 20} 0 L${LEFT + 17} ${SEAT} M${RIGHT - 20} 0 L${RIGHT - 17} ${SEAT}`);
    for (const y of SLATS) {
      fill(g, paint, `M${LEFT} ${y} H${RIGHT} v6.2 H${LEFT} Z`);
      line(g, paintLight, 1, `M${LEFT + 1} ${y + 0.7} H${RIGHT - 1}`);
    }
    fill(g, paintDark, `M${LEFT - 1} ${SEAT + 3} H${RIGHT + 1} v3.4 H${LEFT - 1} Z`);
    fill(g, paint, `M${LEFT - 1} ${SEAT - 1} H${RIGHT + 1} v4.6 H${LEFT - 1} Z`);
    line(g, paintLight, 1, `M${LEFT} ${SEAT - 0.4} H${RIGHT}`);
    // Here somebody leaned back, and here somebody sat.
    SLATS.forEach((y, i) => {
      const [a, b] = [SAT - 13 - i, SAT + 13 + (i === 1 ? 2 : 0)];
      fill(g, timber, `M${a} ${y} H${b} l-1.6 1.6 l2 1.4 l-2.6 1.4 l1.4 1.8 H${a + 1} l-1.8 -1.6 l2.2 -1.4 l-2 -1.8 Z`);
      line(g, paint, 0.9, `M${a + 5} ${y + 2} h9 M${a + 9} ${y + 4.2} h10`);
    });
    fill(g, timber, `M${SAT - 13} ${SEAT - 1} h11 l-1 2 l1.4 2.6 h-12 l1.6 -2.4 Z M${SAT + 2} ${SEAT - 1} h11 l-1 2 l1.4 2.6 h-12 l1.6 -2.4 Z`);
    // It is still that wet.
    line(g, paint, 1.8, `M${LEFT + 14} ${SEAT + 6} v3 M${RIGHT - 8} ${SEAT + 6} v4.4 M${LEFT + 27} -23.6 v1.6`);
  };
  /** The pot with what is left, and the brush over it. */
  const pot = (g: Pen) => at(g, LEFT + 34, 0, 0, 1, () => {
    fill(g, pick("#c3cad0", "#8b939d"), "M-6.4 1 V-11 H6.4 V1 Z");
    fill(g, paint, "M-6.4 -11 H6.4 V-8 q-1.4 3 -3 0 q-1.4 -1 -2.6 0 q-1 5 -2.6 0 q-1.4 -1 -4.6 0 Z");
    line(g, timber, 2.2, "M8.6 -14 L15 -16.6");
    fill(g, iron, "M5 -14.8 L9 -16 L10 -12.8 L6 -11.6 Z");
    fill(g, paintDark, "M-1 -13.6 L5 -14.8 L6 -11.6 L0 -10.6 Z");
  });
  /** The sign fell over when the wind came, and there it lies: a brush, and a good deal of green. */
  const sign = (g: Pen) => {
    line(g, timber, 3, `M${SIGN - 32} -1.4 L${SIGN - 10} -6`);
    at(g, SIGN, -11, 0.2, 1, () => {
      fill(g, yellowDark, "M-16.4 -10.4 H16.4 V11 H-16.4 Z");
      fill(g, yellow, "M-14.8 -8.8 H14.8 V8.2 H-14.8 Z");
      line(g, paint, 5.4, "M-9.6 3.6 H-1");
      at(g, -1, 2.4, 0.72, 1, () => {
        line(g, timber, 3.2, "M0 -9 V-14.4");
        fill(g, iron, "M-4 -9.6 H4 V-5.6 H-4 Z");
        fill(g, paintDark, "M-4 -5.6 H4 L3 .8 Q0 2.4 -3 .8 Z");
      });
    });
    line(g, `rgb(${leaf})`, 1.3, `M${SIGN - 14} 1 q-1 -5 -4 -7 M${SIGN - 12} 1 q0 -5 1 -8 M${SIGN + 6} 1 q0 -4 -2 -7 M${SIGN + 9} 1 q0 -4 3 -6 M${SIGN + 17} 1 q0 -5 3 -8 M${SIGN + 14} 1 q0 -3 -1 -5`);
  };
  /** In Japan there is one of these wherever one could get thirsty. */
  const machine = (g: Pen) => at(g, MACHINE, 0, 0, 1, () => {
    const [red, redDark] = [pick("#d8584c", "#a84a43"), pick("#b8443a", "#8d3f3a")];
    fill(g, iron, "M-18 1 V-2 H19 V1 Z");
    fill(g, red, "M-20 -2 V-76 Q-20 -78 -18 -78 H18 Q20 -78 20 -76 V-2 Z");
    fill(g, redDark, "M15.6 -2 V-78 H18 Q20 -78 20 -76 V-2 Z");
    fill(g, glass("#f4f6f4", "#ffe9c0"), "M-16 -73 H12 V-33 H-16 Z");
    const kinds = [pick("#5b93c4", "#5b8ab4"), pick("#f0b24a", "#dba24a"), pick("#6fae72", "#66a06a"), pick("#c9617f", "#b85c77"), pick("#8a6a52", "#7f6350")];
    for (let row = 0; row < 3; row++) {
      const y = -61.4 + row * 12.6;
      for (let i = 0; i < 5; i++) {
        const ink = kinds[(i * 2 + row * 3) % 5];
        // Bottles above, cans below.
        fill(g, ink, row < 2 ? `M${-14 + i * 5.2} ${y} v-6 l1 -2 v-1.6 h1.8 v1.6 l1 2 v6 Z` : `M${-14 + i * 5.2} ${y} v-7 h3.8 v7 Z`);
        line(g, pick("#fffaf0", "#fff2d8"), 1.1, `M${-13.4 + i * 5.2} ${y - 3.4} h2.6`);
      }
      line(g, pick("#b9c2c8", "#b09a78"), 1.4, `M-16 ${y + 1.2} H12`);
    }
    fill(g, pick("#fdf0e6", "#d9b9a4"), "M-16 -29 H5 V-22 H-16 Z M8 -31 h4 v7 h-4 Z");
    fill(g, iron, "M-14 -15 H10 V-6 H-14 Z M9 -20.4 h2.6 v1.6 h-2.6 Z");
    line(g, redDark, 1, "M-14 -15.6 H10");
  });

  /** A head from behind, that looks over one shoulder or the other: `turn` goes from -1 to 1, and at 0 one sees nothing but hair. */
  const fromBehind = (g: Pen, turn: number, down: number, { open, says, brows }: { open: number; says: number; brows: number }) => {
    const { skin, shade, blush } = skins.warm;
    const hair = pick("#3a3038", "#4a4250");
    fill(g, shade, "M-3.4 -4 h6.8 v6 q-3.4 2 -6.8 0 Z");
    fill(g, hair, "M-9 -8.4 C-10.4 -21.4 10.4 -21.4 9 -8.4 C9 -3.6 5.6 -1.4 0 -1.4 C-5.6 -1.4 -9 -3.6 -9 -8.4 Z");
    for (const side of [-1, 1]) oval(g, skin, side * 8.8 * (1 - Math.abs(turn)) - turn * 0.6, -7.4, 1.8, 2.4);
    if (Math.abs(turn) < 0.08) return;
    at(g, 0, 0, 0.12 * down * Math.sign(turn), 1, () => {
      g.scale(turn, 1);
      fill(g, skin, "M8.6 -13.4 C9.4 -11.6 9.4 -10 9.6 -9 L11.8 -6.2 Q11.4 -5.2 10 -5.2 C10.2 -1.4 7.4 .4 4 .4 C.4 .4 -1 -2 -1.2 -5 L-.6 -10 C.6 -14 5 -15.4 8.6 -13.4 Z");
      oval(g, blush, 4.6, -3.8, 2, 1.4);
      oval(g, skin, -1, -6.8, 2, 2.6);
      line(g, shade, 0.8, "M-1.4 -7.8 q1.4 .4 .6 2");
      eyes(g, [[6.6, -7.8 + 0.8 * down]], 1.5, open, dark);
      line(g, pick("#4a4046", "#3a343c"), 0.8, "M3.8 -7.6 a2.8 2.7 0 1 0 5.6 0 a2.8 2.7 0 1 0 -5.6 0 M3.8 -8 L-.6 -8.4");
      line(g, hair, 0.9, `M4.8 ${-11.4 - brows} q1.6 -.9 3.4 0`);
      if (says > 0.05) oval(g, mouthInk, 7.6, -2.6, 1.2 + 0.4 * says, 0.6 + 1.5 * says);
      else line(g, mouthInk, 1, "M5.8 -2.4 q1.8 .8 3 -.4");
    });
  };
  /** From behind, 66 high, and with the pattern of the bench on the back. `hand` is the one that has been there, `green` how much of the paint on it one sees; `sighs` lets the shoulders down. */
  const sitter = (g: Pen, { hand, green, looks, down, turn, sighs, says, brows, open, breath }: { hand: Place; green: number; looks: number; down: number; turn: number; sighs: number; says: number; brows: number; open: number; breath: number }) => {
    fill(g, suitDark, "M-7.6 -24 H7.6 L7 -2 H1.2 L0 -15 L-1.2 -2 H-7 Z");
    // The seat of the trousers has been there as well.
    fill(g, paint, "M-6.2 -15.4 L-1.6 -15.2 L-2.2 -13.6 L-1.4 -12.2 L-3.4 -11.6 L-3 -10.4 L-6 -10.8 L-5.4 -12.6 L-6.4 -13.8 Z M1.4 -15.2 L6.2 -15.8 L5.6 -14 L6.4 -12.6 L4.6 -11.8 L5 -10.2 L2 -10.6 L2.6 -12.4 L1.6 -13.4 Z");
    fill(g, dark, "M-7.8 1 v-2 q.6 -2 3.6 -2 q2.6 0 3 2 v2 Z M1.2 1 v-2 q.6 -2 3.4 -2 q2.8 0 3.2 2 v2 Z");
    const low = 1.8 * sighs;
    at(g, 0, -20, 0.05 * turn, 1, () => at(g, 0, 20, 0, 1, () => {
      arm(g, suitDark, 6, skins.warm, [8.4, -42 + low], [13.6, -32 + low * 0.6], [12, -21 + low * 0.4]);
      const back = `M-10.4 -17 C${-11.6 - breath * 0.4} -28 -12 -42 -5 -46.6 H5 C12 -42 ${11.6 + breath * 0.4} -28 10.4 -17 Q0 -14.6 -10.4 -17 Z`;
      at(g, 0, low, 0, 1, () => {
        fill(g, suit, back);
        line(g, suitDark, 1, "M0 -44 V-16 M0 -23 l1.2 6.6");
        g.save();
        g.clip(new Path2D(back));
        for (const print of PRINTS) line(g, paint, 1.5, print);
        g.restore();
        fill(g, suitLight, "M-6 -46.8 Q0 -44 6 -46.8 L5 -43.8 Q0 -41.6 -5 -43.8 Z");
        line(g, pick("#ffffff", "#e3e0da"), 1.6, "M-4.6 -47.4 Q0 -45.6 4.6 -47.4");
        at(g, 0, -47.6, 0, 1, () => fromBehind(g, looks, down, { open, says, brows }));
      });
      const bends = elbow([-8.6, -41.6 + low], hand, ARM, [-1, 0.5]);
      arm(g, suitLight, 6.2, skins.warm, [-8.6, -41.6 + low], bends, hand);
      // The fingers go on where the lower arm ends: up when the hand is up, and down when it hangs.
      at(g, ...hand, Math.atan2(hand[0] - bends[0], bends[1] - hand[1]), 1, () => {
        oval(g, paint, 0, 0, 2.5 * green);
        line(g, skins.warm.skin, 1.2, "M-1.6 -2.6 v-1.6 M0 -3 v-1.8 M1.6 -2.6 v-1.6");
      });
    }));
  };
  const briefcase = (g: Pen) => at(g, SITTER + 21, 0, 0, 1, () => {
    fill(g, pick("#7a5342", "#644a3f"), "M-8 1 V-13 H8 V1 Z");
    line(g, pick("#5f3f32", "#4d3931"), 1.4, "M-3 -13 V-16.4 H3 V-13 M-8 -8 H8");
    line(g, pick("#e4b44e", "#c29a4c"), 1.6, "M0 -8.6 v1.6");
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => park(g));
        garden(g);
        sign(g);
        bench(g);
        pot(g);
        machine(g);
        briefcase(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = t % ROUND;
        const breath = Math.sin(beat * 15);
        behind(g, () => {
          crowns(g, beat, TREES);
          // Once in the minute it goes there and back.
          const faces = Math.max(-1, Math.min(1, 5 * Math.cos(beat + 0.6)));
          swan(g, beat, -178 + 62 * Math.sin(beat + 0.6), faces < 0 ? Math.min(-0.2, faces) : Math.max(0.2, faces));
        });
        shed(g, MACHINE - 3, -50, 44, 0.44 + 0.01 * Math.sin(beat * 47));

        // Green! So that is what it meant. A sigh; then from the other side: is it really everywhere? It is.
        const reads = between(s, 3.4, 7, 0.6);
        const sighs = between(s, 6.6, 9, 0.6);
        const other = between(s, 9.4, 12.6, 0.6);
        const feels = between(s, 12.8, 15.6, 0.7);
        const shows = 1 - between(s, 7.2, 16, 0.8);
        const rests: Place = [-12.6, -21];
        const shown: Place = [-18.6, -50 + 0.8 * breath];
        const felt: Place = [-1 + 2.4 * Math.sin(s * 5), -31 + 1.6 * Math.cos(s * 5)];
        const hand = mix(mix(rests, shown, shows), felt, feels);
        const looks = -1 + 2 * other;
        const down = 1.4 * Math.max(reads, sighs, other, feels);
        at(g, SITTER, 0, 0, 1, () => sitter(g, {
          hand, green: 1 - between(s, 13.2, 14.5, 0.3), looks, down,
          turn: other - 0.8 * feels + 0.5 * other * Math.sin(s * 4), sighs,
          says: 0.9 * Math.max(1 - smooth((s - 2.6) / 0.5), smooth((s - 16.8) / 0.4)) + 0.3 * sighs, brows: 1.2 * Math.max(1 - smooth((s - 5) / 0.6), smooth((s - 16.4) / 0.4)),
          open: blinks(t, 7.8) * (1 - 0.7 * between(s, 7.2, 8.6, 0.3)), breath,
        }));
      },
    },
  };
};
