import type { MakeOwnPage } from "../../costume";
import { faces } from "../../faces";
import { elbow } from "../../joints";
import { TAU, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { quietNight } from "./quietNight";

/** Where she stands, where the three legs of the telescope meet, and where the child stands. */
const [MOTHER, STAND, CHILD] = [-16, { x: 23, y: -46 }, 66];
/** How long each half of their arms is. */
const ARMS = { mother: 10.6, child: 6.7 };
/** How the telescope points up, and how far its two ends are from there. */
const [AIM, EYEPIECE, FRONT] = [-0.4, 20, 32];
/** Where her eye belongs. */
const EYEPIECE_AT = { x: STAND.x - EYEPIECE * Math.cos(AIM), y: STAND.y - 3.4 - EYEPIECE * Math.sin(AIM) };
/** Seconds of every thirty: she turns a small wheel, wipes the glass, and has a look with her own eyes; and those at which the child says it. */
const [TURNS, WIPES, LOOKS_UP, SAYS] = [[3, 8], [12], [19.4], [1.4, 9.4, 16, 25]] as const;

/** Discover: ten minutes at the telescope, and nothing to be seen. The cap is still on. */
export const capStillOn: MakeOwnPage = (look) => {
  const { light, ink, ground, others, shine, glass, pick, lamp, pale, near, hint, behind, dark, wood, woodDark } = quietNight(look);
  const { skinOf, hairOf, warmEdge, face } = faces(look, { ink, dark, lamp });
  const own = skinOf("fair");
  const hair = hairOf([92, 62, 52]);
  const [coat, coatDark] = [ink(0.9, 0.62, [92, 116, 172]), ink(0.92, 0.5, [64, 84, 138])];
  const [jacket, jacketDark] = [ink(0.94, 0.72, [246, 186, 78]), ink(0.94, 0.58, [206, 140, 44])];
  const [red, redLight] = [ink(0.98, 0.84, [220, 32, 48]), ink(0.96, 0.84, [242, 92, 92])];
  const [tube, tubeDark, brass] = [ink(0.92, 0.68, light ? [240, 242, 248] : [186, 194, 216]), ink(0.6, 0.5, [126, 138, 170]), ink(0.9, 0.7, [200, 154, 76])];

  /** The telescope lies on its stand, its front up to the right. Over that front there is still a cap, as red as a cap can be. */
  const telescope = (g: Pen, shakes: number) => {
    for (const x of [-12, 13]) line(g, wood, 2.6, `M${STAND.x} ${STAND.y}L${STAND.x + x} 0`);
    line(g, woodDark, 2.6, `M${STAND.x} ${STAND.y}L${STAND.x + 1.6} 0`);
    oval(g, tubeDark, STAND.x, STAND.y + 0.4, 3.4);
    at(g, STAND.x, STAND.y - 3.4, AIM + shakes, 1, () => {
      line(g, tubeDark, 3.2, `M${-EYEPIECE} 0H-12`);
      fill(g, pick(dark, "#565e7c"), `M${-EYEPIECE - 2.6} -2.6H${-EYEPIECE + 1}V2.6H${-EYEPIECE - 2.6}Z`);
      fill(g, tube, `M-14 -4H8L10 -5.6H${FRONT}V5.6H10L8 4H-14Z`);
      line(g, tubeDark, 0.8, `M-14 -4H8L10 -5.6H${FRONT}V5.6H10L8 4H-14Z`);
      for (const x of [-9, 6]) fill(g, brass, `M${x} -4.6H${x + 2.4}V4.6H${x}Z`);
      // The cap, with the small loop by which one could take it off.
      fill(g, red, `M${FRONT - 1.4} -7H${FRONT + 5}Q${FRONT + 6.4} -7 ${FRONT + 6.4} -5.6V5.6Q${FRONT + 6.4} 7 ${FRONT + 5} 7H${FRONT - 1.4}Z`);
      line(g, redLight, 1.1, `M${FRONT + 1} -5V5`);
      line(g, red, 1.5, `M${FRONT + 6} -2.4q4 2.4 0 4.8`);
    });
  };
  /** A yellow duster with a red check: it comes out of the hand, hangs from it, and swings as she rubs. */
  const duster = (g: Pen, out: number, swings: number) => at(g, 0.6, 0, 0.3 * swings, 1, () => {
    g.scale(1, Math.max(0.05, out));
    const cloth = "M-1.8 -3.4Q2.4 -5.4 4.6 -2.4L7.4 10.6Q4.4 9.4 2.6 11.6Q-.4 10.4 -3 12.4Q-4.4 4 -1.8 -3.4Z";
    fill(g, jacket, cloth);
    g.save();
    g.clip(new Path2D(cloth));
    line(g, red, 0.9, "M-6 1.6L9 -.4M-6 6L9 4M-6 10.4L9 8.4M-1.6 -6L-1 14M2 -6L4 14");
    g.restore();
    line(g, jacketDark, 0.6, cloth);
  });
  const shoes = (g: Pen, x: number, side: number, colour: string) => {
    fill(g, colour, `M${x - 2.8} 0V-4.6H${x + 2.8}V0Z`);
    oval(g, colour, x + side * 2, -1.2, 3.6, 2.2);
  };
  /** The child, 37 high, seen from the front, its face towards the one it is talking to. */
  const child = (g: Pen, says: number, hops: number, open: number) => {
    at(g, 0, -hops, 0, 1, () => {
      for (const x of [-3.4, 3.4]) { line(g, ink(0.84, 0.48, [98, 84, 128]), 4.8, `M${x} -11V-3.6`); shoes(g, x, -1, ink(0.88, 0.5, [70, 78, 112])); }
      const other: Place = [9.6 + 6.2 * says, -11.4 - 9 * says];
      line(g, jacketDark, 4.8, `M6 -21L${elbow([6, -21], other, 5.6, [1, 0.3])}L${other}`);
      oval(g, own.skin, other[0], other[1] + 0.8, 2.2);
      fill(g, jacket, "M-8 -8C-9.4 -15 -9 -21 -5 -23.6Q0 -25.4 5 -23.6C9 -21 9.4 -15 8 -8Q0 -6.4 -8 -8Z");
      line(g, jacketDark, 0.9, "M0 -24.4V-7.4");
      at(g, 0, -31.4, -0.07 * says, 0.94, () => {
        oval(g, hair, 1.4, -1.6, 9.8, 9.4);
        face(g, own, hair, { turn: -0.8, down: -0.4, open, lift: 0.5 + 0.8 * says, smile: 0.7 + 0.9 * says, r: 1.6 });
        // A woollen hat.
        fill(g, jacketDark, "M-9.4 -3.6C-10.4 -14 10.8 -14 10 -3.6Q0 -6.8 -9.4 -3.6Z");
        line(g, jacket, 2.6, "M-9.2 -4Q0 -7.4 9.8 -4");
        oval(g, jacket, 0.6, -13, 2.8);
      });
    });
  };
  /** She stands bent to the eyepiece, and straight, 55 high, for a look at the sky. */
  const mother = (g: Pen, looksUp: number, turns: number, wipes: number, open: number, twist: number) => {
    const straight = Math.max(looksUp, 0.75 * wipes);
    for (const [x, colour] of [[-4, ink(0.84, 0.42, [78, 74, 104])], [3.4, ink(0.82, 0.48, [96, 92, 126])]] as const) { line(g, colour, 5.4, `M${x} -17L${x} -4.6`); shoes(g, x, 1, ink(0.88, 0.46, [106, 72, 66])); }
    const lean = 0.34 * (1 - straight);
    const head = [2 + 40 * Math.sin(lean) * 0.72, -46 + 6.6 * (1 - straight)];
    at(g, 0, -15, lean, 1, () => {
      fill(g, coat, "M-8.6 3.4C-10 -6 -9.4 -16 -5.8 -20.6Q0 -23 5.8 -20.6C9.4 -16 9.8 -6 8.6 3.4Q0 5.4 -8.6 3.4Z");
      line(g, coatDark, 0.9, "M4.6 -20.6V3.6M-8.6 -1H3");
    });
    const at0 = [EYEPIECE_AT.x - MOTHER, EYEPIECE_AT.y];
    at(g, head[0], head[1], 0.16 * (1 - straight), 1, () => {
      const turn = 1;
      line(g, hair, 4.6, "M-6 1Q-10.6 6 -8 12");
      oval(g, hair, -1.8, -1.8, 10, 9.6);
      face(g, own, hair, { turn, down: 0.4 - 1.8 * looksUp, open, lift: 0.3 + 0.7 * looksUp, smile: 0.4 - 0.9 * looksUp, r: 1.5, shuts: straight > 0.5 ? undefined : -1 });
      fill(g, hair, "M-9 3C-11 -6 -7.6 -11.6 -.6 -11.6C6 -11.6 9.4 -7.6 8 -4Q3.6 -7.6 -1.6 -6.4Q-5 -4 -6 2Z");
      warmEdge(g, -1, 10, 9.8, -1.8);
    });
    // One hand is at the small wheel, or wipes the glass.
    const shoulder: Place = [5.4 * Math.cos(lean) + 19.4 * Math.sin(lean), -15 + 5.4 * Math.sin(lean) - 19.4 * Math.cos(lean)];
    const hand = mix(mix([at0[0] + 8.4, at0[1] - 1], [at0[0] + 1, at0[1] - 1], wipes), [13, -20], looksUp * 0.8);
    const bends = elbow(shoulder, hand, ARMS.mother, [0.1, 1]);
    for (const [colour, wide] of [[coatDark, 6], [coat, 5]] as const) line(g, colour, wide, `M${shoulder}L${bends}L${mix(bends, hand, 0.84)}`);
    at(g, hand[0], hand[1], twist * turns, 1, () => {
      if (wipes > 0) duster(g, wipes, twist);
      oval(g, own.skin, 0, 0, 2.9, 2.6);
    });
  };

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          fill(g, pale, "M-330 0V-14Q-270 -22 -226 -38Q-190 -56 -150 -56Q-116 -54 -84 -30Q-50 -12 0 -10Q90 -8 140 -16Q190 -30 230 -24V0Z");
          fill(g, near, "M-170 -54V-68H-130V-54ZM-122 -53V-61H-104V-46Z");
        });
        ground(g);
        shine(g, -46, -6, 56, 0.9);
        // The case it came in, and a lamp on it that is not to blind anybody.
        fill(g, ink(0.86, 0.5, [122, 92, 84]), "M-66 0V-9.6H-34V0Z");
        line(g, brass, 1.2, "M-60 -9.4V0M-40 -9.4V0");
        fill(g, ink(0.7, 0.5, [104, 118, 148]), "M-51 -9.6V-12H-41V-9.6ZM-50.4 -18.4H-41.6L-44 -21.6H-48Z");
        fill(g, glass("#f1ead8", "#ffe2a4"), "M-50 -12V-18.4H-42V-12Z");
      },
      moves: (g, t) => {
        const since = t % 30;
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        behind(g, () => {
          // The dome on its hill turns a little now and then, and its slit goes with it.
          const turned = 0.55 * often(1) + 0.18 * often(3);
          fill(g, near, "M-172 -68A22 21 0 0 1 -128 -68Z");
          const slit = -150 + 17 * Math.sin(turned);
          fill(g, pale, `M${slit - 3.4 * Math.cos(turned)} -68Q${slit - 3.4} -82 ${-150 + 5 * turned} -88.6Q${slit + 3.4} -82 ${slit + 3.4 * Math.cos(turned)} -68Z`);
          fill(g, hint([255, 200, 120], 0.44), "M-116 -58h4v5h-4Z");
        });
        others(g, [[-90, -74], [-30, -86], [66, -84], [96, -66], [128, -82], [170, -62], [194, -86], [-64, -58]], t);
        const straight = momentOf(since, LOOKS_UP, 4, 0.8);
        const [turns, wipes, says] = [momentOf(since, TURNS, 2.4, 0.4), momentOf(since, WIPES, 2.6, 0.5), momentOf(since, SAYS, 2.4, 0.3)];
        telescope(g, 0.012 * often(120) * Math.max(turns, wipes));
        at(g, MOTHER, 0, 0, 1, () => mother(g, straight, turns, wipes, blinks(t, 7), 0.7 * often(90)));
        // It cannot stand still for all it wants to say.
        const treads = 0.05 * often(31) * (1 - says);
        const hops = 3.4 * Math.abs(often(75)) * momentOf(since, [16, 25], 2.4, 0.3);
        at(g, CHILD, 0, treads, 1, () => {
          child(g, says, hops, blinks(t, 12));
          // It shows the cap, which it is far too small to get at; in between the arm hangs down.
          const shoulder: Place = [-5.4, -21 - hops];
          const [handX, handY] = mix([-10.4, -9.8], [-13.2, -31.4], says);
          const hand: Place = [handX, handY - hops];
          const bends = elbow(shoulder, hand, ARMS.child, [-1, 0.3]);
          for (const [colour, wide] of [[jacketDark, 5.6], [jacket, 4.6]] as const) line(g, colour, wide, `M${shoulder}L${bends}L${mix(bends, hand, 0.8)}`);
          oval(g, own.skin, ...hand, 2.3);
          for (const x of [-1.2, 0, 1.2]) line(g, own.skin, 1.5, `M${hand}l${x * says} ${-3.8 * says}`);
        });
      },
    },
  };
};
