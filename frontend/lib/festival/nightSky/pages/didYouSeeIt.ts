import type { MakeOwnPage } from "../../costume";
import { faces, type Mood } from "../../faces";
import { elbow } from "../../joints";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietNight } from "./quietNight";

/** The two on their bench. */
const [ONE, OTHER, LAMP] = [2, 40, 74];
/** How long each half of an arm is. */
const ARM = 10.4;
/** His flask stands beside him on the bench, and it is before his chest while he pours; each time that is its middle, seen from him. */
const [STANDS, POURED]: Place[] = [[21.4, -23], [5.4, -28.8]];
/** A star falls and only the one sees it, for the other is pouring the tea; then it is the other way round, for the one is drinking it. */
const [FIRST, SECOND, BEGINS] = [4, 34, 4.8];
/** In between there is one that nobody sees, for the one is drinking and the other looks at the flask; and once an arm goes up, and there was nothing. */
const [UNSEEN, NOTHING] = [19.3, 47.5];
/** Seconds after a star at which the arm goes up, at which the other one looks, and at which both let their heads hang. */
const [POINTS, LOOKS, GIVES_UP] = [0.3, 1.9, 6];
type Person = { turn: number; down: number; open: number; lift: number; smile: number; pours?: number };

/** TIL: "There!" The other one was just pouring the tea. "Where?" It is always so. */
export const didYouSeeIt: MakeOwnPage = (look) => {
  const { light, ink, ground, others, fallingStar, shine, glass, pick, lamp, pale, near, hint, behind, smoke, burns, dark, wood, woodDark } = quietNight(look);
  const { skinOf, hairOf, warmEdge, face } = faces(look, { ink, dark, lamp });
  const [ones, others_] = [skinOf("tan"), skinOf("fair")];
  const [black, grey] = [hairOf([54, 44, 50]), ink(0.74, 0.66, light ? [150, 146, 158] : [186, 182, 194])];
  const [green, greenDark] = [ink(0.9, 0.64, [96, 150, 96]), ink(0.92, 0.52, [66, 114, 72])];
  const [plum, plumDark] = [ink(0.88, 0.62, [150, 98, 158]), ink(0.9, 0.5, [112, 68, 122])];
  const [flask, tea] = [ink(0.94, 0.7, [214, 66, 58]), ink(0.96, 0.8, [196, 122, 48])];

  /** Somebody who sits on the bench, 52 high with it, legs and all, but without arms and head. */
  const sits = (g: Pen, coat: string, coatDark: string, legs: string, toes: number) => {
    for (const x of [-3.6, 3.8]) {
      line(g, legs, 5.8, `M${x} -17.6Q${x + 1} -13 ${x + 1} -5`);
      fill(g, ink(0.88, 0.5, [112, 78, 68]), `M${x - 2.2} ${0.6 - toes}V-6H${x + 4}V${0.6 - toes}Z`);
      oval(g, ink(0.88, 0.5, [112, 78, 68]), x + 1, -0.8 - toes, 4, 2.4);
    }
    fill(g, coat, "M-9.6 -16C-11 -25 -10 -33 -6 -36Q0 -38.4 6 -36C10 -33 11 -25 9.6 -16Q0 -13.8 -9.6 -16Z");
    line(g, coatDark, 0.9, "M0 -36.8V-15");
    line(g, coatDark, 2.6, "M-5.6 -36Q0 -33 5.6 -36");
  };
  const bent = (x: number, hand: Place) => elbow([x, -32.6], hand, ARM, [Math.sign(x), 0.5]);
  const arm = (g: Pen, coat: string, coatDark: string, skin: string, x: number, hand: Place, points = 0, bends = bent(x, hand)) => {
    for (const [colour, wide] of [[coatDark, 6], [coat, 5]] as const) line(g, colour, wide, `M${x} -32.6L${bends}L${hand}`);
    oval(g, skin, hand[0], hand[1], 2.8, 2.6);
    if (points > 0) line(g, skin, 1.9, `M${hand[0]} ${hand[1]}l${3.4 * points} ${-3.8 * points}`);
  };
  /** She has short black hair and a cap over it. */
  const hers = (g: Pen, { turn, down, open, lift, smile }: Person) => at(g, 0.6, -45.6, 0.05 * turn, 1, () => {
    oval(g, black, -turn * 1.8, -1.2, 10, 9.8);
    face(g, ones, black, { turn, down, open, lift, smile, r: 1.5 } satisfies Mood);
    at(g, -turn * 1.7, 0, 0, 1, () => {
      fill(g, black, "M-9.2 3.4C-10.4 -4 -8 -8 -4 -9L4 -9C8 -8 10.4 -4 9.2 3.4Q8.4 -2.6 5 -5.4H-5Q-8.4 -2.6 -9.2 3.4Z");
      fill(g, greenDark, "M-9.8 -5C-10.4 -15 10.4 -15 9.8 -5Q0 -8.4 -9.8 -5Z");
      line(g, green, 2, "M-9.8 -5.2Q0 -8.8 9.8 -5.2");
    });
    warmEdge(g, 1, 10, 9.8, -1.8);
  });
  /** He has grey hair, less than there used to be, and a beard. */
  const his = (g: Pen, { turn, down, open, lift, smile }: Person) => at(g, -0.4, -45.8, 0.05 * turn, 1, () => {
    oval(g, grey, -turn * 2.4, -0.4, 9.6, 8);
    const { x, wide, mouth } = face(g, others_, grey, { turn, down, open, lift, smile, r: 1.5 });
    const cx = x * 0.7;
    fill(g, grey, `M${cx - 8} 2C${cx - 8} 8.6 ${cx - 4} 11.4 ${cx} 11.4C${cx + 4} 11.4 ${cx + 8} 8.6 ${cx + 8} 2C${cx + 6} 4.6 ${x + 3.6} 3.6 ${x + 2.6} ${mouth - 1.4}Q${x} ${mouth - 2.6} ${x - 2.6} ${mouth - 1.4}C${x - 3.6} 3.6 ${cx - 6} 4.6 ${cx - 8} 2Z`);
    line(g, dark, 0.9, `M${x - 1.8 * wide} ${mouth + 0.6}Q${x} ${mouth + 0.8 + 1.4 * smile} ${x + 1.8 * wide} ${mouth + 0.6}`);
    warmEdge(g, 1, 9.4, 9.2, -0.6);
  });
  const mug = (g: Pen, x: number, y: number, tips: number) => at(g, x, y, tips, 1, () => {
    line(g, pick("#c9cfdd", "#8f95a8"), 1.2, "M3.4 -4.4q3.4 -.2 3 2.2t-3 1.6");
    fill(g, pick("#f3f5fa", "#c6cad8"), "M-3.8 -6H3.8L3.2 1.6H-3.2Z");
    line(g, pick("#c3cadb", "#868ca2"), 0.6, "M-3.8 -6H3.8L3.2 1.6H-3.2Z");
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-30L-284 -62L-256 -46L-214 -84L-178 -52L-148 -60L-92 -22L-30 -12H60L110 -28L150 -46L186 -34L230 -42V0Z");
          // The hut stands on the shoulder of the mountain.
          fill(g, near, "M-150 -20V-37H-108V-20Z");
          fill(g, near, "M-156 -35L-143 -52H-115L-102 -35ZM-121 -49V-60H-114.6V-49Z");
          fill(g, near, "M-196 0Q-160 -24 -128 -21Q-90 -18 -50 0Z");
          for (const x of [-141, -125]) fill(g, hint([255, 200, 120], burns ? 0.5 : 0.22), `M${x} -32h6v6h-6Z`);
        });
        ground(g);
        shine(g, LAMP, -10, 56, 1);
        // The bench: two halves of a trunk on their feet.
        for (const x of [-14, 54]) fill(g, woodDark, `M${x - 3} 1L${x - 2} -13H${x + 4}L${x + 5} 1Z`);
        fill(g, wood, "M-24 -17Q-26 -13 -22 -12.4H65Q69 -13 67 -17Z");
        line(g, woodDark, 0.8, "M-18 -14.6H8M22 -14.2H56");
        // A lamp on a stone beside it.
        fill(g, pick("#b4bccc", "#454e66"), `M${LAMP - 11} 1C${LAMP - 11} -5 ${LAMP - 4} -6.4 ${LAMP} -6C${LAMP + 8} -6 ${LAMP + 11} -3 ${LAMP + 11} 1Z`);
        const iron = pick("#626c86", "#7c869e");
        line(g, iron, 1, `M${LAMP - 3.4} -17Q${LAMP} -24.6 ${LAMP + 3.4} -17`);
        fill(g, glass("#e9eef6", "#ffe2a4"), `M${LAMP - 4} -7.6H${LAMP + 4}V-15H${LAMP - 4}Z`);
        fill(g, iron, `M${LAMP - 5} -5.6H${LAMP + 5}V-8H${LAMP - 5}ZM${LAMP - 5} -14.6L${LAMP - 2.6} -18H${LAMP + 2.6}L${LAMP + 5} -14.6Z`);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => smoke(g, -118, -60, t, 30));
        others(g, [[-60, -82], [-16, -88], [30, -76], [70, -86], [182, -80], [204, -56], [-104, -78], [118, -52]], t);
        const now = (t + BEGINS) % 60;
        fallingStar(g, (now - FIRST) / 1.2, 150, -84, 50);
        fallingStar(g, (now - UNSEEN) / 1.3, 196, -88, 56);
        fallingStar(g, (now - SECOND) / 1.2, 168, -76, 54);
        /** From 0 to 1 while one of the two shows the other one where it was, and while the other one looks for it. */
        const turnAt = (stars: readonly number[]) => ({ shows: momentOf(now, stars.map((when) => when + POINTS), GIVES_UP - POINTS, 0.4), seeks: momentOf(now, stars.map((when) => when + LOOKS), GIVES_UP + 0.4 - LOOKS, 0.4) });
        const [one, two] = [turnAt([FIRST, NOTHING]), turnAt([SECOND])];
        const sighs = Math.max(momentOf(now, [FIRST + GIVES_UP + 0.6], 2.4, 0.5), momentOf(now, [SECOND + GIVES_UP + 0.6], 2.4, 0.5));
        // He pours until he looks up, and a little longer than he should.
        const pours = momentOf(now, [1], 7, 1);
        const spills = momentOf(now, [FIRST + LOOKS + 0.4], 1.6, 0.4);
        // Her mug is empty before it is his turn to have seen one.
        const drinks = momentOf(now, [18, 26, 33.2], 2.8, 0.7);
        const screws = momentOf(now, [UNSEEN - 1], 3, 0.5);
        const waits = Math.max(0, 1 - Math.max(one.shows, one.seeks, two.shows, two.seeks, pours, drinks, screws, sighs));
        const breath = 0.4 * often(15);
        at(g, ONE, 0, 0, 1, () => {
          sits(g, green, greenDark, ink(0.84, 0.46, [86, 96, 132]), 0);
          hers(g, {
            turn: 0.85 * one.shows + 0.7 * two.seeks + 0.4 * waits + 0.5 * drinks * (1 - two.seeks), down: -1.4 * (one.shows + two.seeks + 0.7 * waits) + 1 * drinks * (1 - two.seeks) + 1.4 * sighs,
            open: Math.min(blinks(t, 11), 1 - 0.85 * sighs), lift: 1.2 * one.shows + 0.8 * two.seeks, smile: 1.1 + 0.8 * one.shows - 1.2 * two.seeks - 0.7 * sighs,
          });
          arm(g, green, greenDark, ones.skin, 6, mix([9, -17.4], [18.2, -49.4], one.shows), one.shows);
          // One hand always has the mug, so the other one is free to point.
          const [rests, sips]: Place[] = [[-2.6, -21 + breath], [-7.9, -34.6]];
          const hand = mix(rests, sips, drinks);
          mug(g, hand[0] + 3.4 + 2.4 * drinks, hand[1] - 0.6, 0.4 * drinks);
          // Her elbow stays down by her side when she drinks, and only the lower half of the arm comes up.
          arm(g, green, greenDark, ones.skin, -6.4, hand, 0, mix(bent(-6.4, rests), bent(-6.4, sips), drinks));
        });
        at(g, OTHER, 0, 0, 1, () => {
          sits(g, plum, plumDark, ink(0.84, 0.46, [104, 96, 112]), 0);
          his(g, {
            turn: (0.5 * screws - 0.25 * pours) * (1 - one.seeks) + 0.8 * one.seeks + 0.85 * two.shows + 0.4 * waits - 0.4 * drinks * (1 - two.shows), down: 1.5 * Math.max(pours, screws) * (1 - one.seeks) - 1.4 * (one.seeks + two.shows + 0.7 * waits) + 1.4 * sighs,
            open: Math.min(blinks(t, 15), 1 - 0.85 * sighs), lift: 0.9 * one.seeks + 1.2 * two.shows, smile: 0.9 + 0.7 * two.shows - 1.1 * one.seeks - 0.6 * sighs,
          });
          // One hand has his mug on his knees, and with the other one he holds the flask over it.
          mug(g, -4, -19.6, 0);
          arm(g, plum, plumDark, others_.skin, -6, [-8, -20.4]);
          const flaskAt = mix(STANDS, POURED, pours);
          if (pours > 0.9) {
            line(g, tea, 1.5, `M-4 ${-26 + 0.3 * often(200)}V-24.4`);
            if (spills > 0) line(g, tea, 1.2 * spills, "M-5.6 -25Q-6 -21 -5.6 -16.4M-1.6 -25Q-1.4 -21 -1.8 -15.6");
          }
          at(g, flaskAt[0], flaskAt[1], -1.8 * smooth(2 * pours - 1), 1, () => {
            fill(g, flask, "M-3.4 6H3.4V-6L2.2 -8H-2.2L-3.4 -6Z");
            fill(g, pick("#dfe4ee", "#a9b0c4"), "M-2 -7.8H2V-10.6H-2Z");
            line(g, pick("#ffffff", "#d8d2da"), 0.9, "M-1.4 -4V3");
          });
          const shown = two.shows;
          arm(g, plum, plumDark, others_.skin, 6.4, mix(mix([18.2, -19.4], [8.8, -29.6], pours), [19.2, -48.8], shown), shown);
        });
      },
    },
  };
};
