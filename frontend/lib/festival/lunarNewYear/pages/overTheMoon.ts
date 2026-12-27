import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { elbow } from "../../joints";
import type { Place } from "../../people";
import { quietCourt } from "./quietCourt";

/** The booth from post to post, and the lit cloth in it. */
const [LEFT, RIGHT_POST] = [-6, 106];
const CLOTH = { x: -3, y: -78, w: 106, h: 53 };
/** On the cloth: the ground, and the moon that is just coming up behind it. */
const [GROUND, MOON, HIGH_MOON] = [-31, 54, -37];
/** Where the goat is, second for second: over the moon, down and away, in again, and up to the moon, which is rather large. */
const WAY = [[0, 54, 24], [1.5, 78, 0], [4, 116, 0], [5, 116, 0], [5.001, -24, 0], [8.4, 27, 0], [11.4, 27, 0], [14.2, 32, 0], [14.8, 32, 0], [16.4, 15, 0], [17.2, 15, 0], [18.5, 32, 0], [20, 54, 24]] as const;
const ROUND = 20;
const between = (s: number, from: number, to: number, slow = 0.5) => smooth((s - from) / slow) * (1 - smooth((s - to) / slow));
/** The boughs of the old tree that somebody has tied a red ribbon to, with a wish for the year. */
const RIBBONS = [[-186, -46, 11], [-172, -41, 15], [-159, -48, 10], [-146, -40, 13], [-118, -41, 14], [-104, -47, 10], [-91, -41, 15], [-76, -46, 11], [-64, -43, 9]] as const;

/** Where the father stands with one child on his back, and where the other one sits on a stool. */
const [FATHER, STOOL] = [89, 42];

/** TIL: the shadow theatre has come to the fair. How does the goat get over the moon? If one looks closely, one sees who helps it. */
export const overTheMoon: MakeOwnPage = (look) => {
  const { light } = look;
  const { court, pick, dye, red, deep, gold, burns, shed, wood } = quietCourt(look);
  const { pale, near, hint, behind } = farAway(look, { day: [142, 104, 96], night: [186, 158, 160] });
  const shade = pick("#6a4036", "#4c2822");
  const [timber, tiles] = [pick("#7a4a3a", "#6a473d"), pick("#5f6b7d", "#55617a")];

  /** The tree of wishes at the edge of the fair. */
  const tree = (g: Pen) => {
    for (const [x, y, rx, ry] of [[-126, -66, 44, 20], [-164, -56, 30, 14], [-90, -57, 32, 14], [-138, -78, 28, 15], [-108, -76, 26, 13]] as const) oval(g, pale, x, y, rx, ry);
    line(g, near, 9, "M-126 0 C-122 -14 -130 -26 -125 -40");
    line(g, near, 4.4, "M-126 -30 C-138 -42 -152 -44 -172 -50 M-125 -36 C-114 -46 -98 -46 -80 -51 M-126 -38 C-128 -54 -134 -62 -140 -74 M-125 -42 C-120 -56 -114 -62 -108 -72");
    line(g, near, 2.2, "M-152 -46 L-190 -50 M-98 -47.6 L-62 -48");
    fill(g, near, "M-150 0 q3 -7 12 -7 h24 q9 0 13 7 Z");
  };
  /** Each is tied to its bough in a bow, and its ends blow. */
  const ribbons = (g: Pen, beat: number) => {
    const ink = hint(red, 0.42);
    RIBBONS.forEach(([x, y, long], i) => {
      const blows = 2.6 * Math.sin(beat * 9 + i * 0.7) + 1.2 * Math.sin(beat * 16 + i * 1.9);
      line(g, ink, 1.5, `M${x} ${y} Q${x - 1 - blows * 0.3} ${y + long * 0.5} ${x - 2 + blows} ${y + long} M${x} ${y} Q${x + 2 - blows * 0.2} ${y + long * 0.4} ${x + 3 + blows * 0.8} ${y + long * 0.72}`);
      fill(g, ink, `M${x} ${y} l-4.4 -2.4 v4.4 Z M${x} ${y} l4.4 -2.4 v4.4 Z`);
    });
  };

  /** The goat of coloured leather, looking to the right, its feet at 0, 0. `strides` moves its legs, `leaps` stretches them, `looksUp` is its head. */
  const puppet = (g: Pen, strides: number, leaps: number, looksUp: number) => {
    const leg = (x: number, swing: number) => at(g, x, -8, swing, 1, () => {
      line(g, shade, 2.3, `M0 0 L.4 4.4 L${-0.6 - leaps * 0.8} 7.6`);
      line(g, dye(red, 0.9), 0.8, "M.1 1 L.4 3.6");
    });
    leg(-6.4, 0.62 * strides * (1 - leaps) + 1.05 * leaps);
    leg(-4, -0.62 * strides * (1 - leaps) + 0.8 * leaps);
    leg(5, 0.62 * strides * (1 - leaps) - 1.1 * leaps);
    leg(7.2, -0.62 * strides * (1 - leaps) - 0.84 * leaps);
    fill(g, shade, "M-9.4 -9 C-11 -15 -7 -18 -2 -17 C2 -18.4 7 -17.6 9.4 -14 C10.6 -10.4 8 -7 4 -6.8 C-1 -6 -7 -5.6 -9.4 -9 Z M-9 -13.6 L-13 -17 L-11.4 -11.6 Z");
    // What is cut out of the leather lets the light through.
    for (const [x, y] of [[-5.6, -12.4], [-1, -13], [3.6, -12.4]] as const) {
      oval(g, pick("#f3d9a6", "#ffd48a"), x, y, 1.7);
      oval(g, dye(red, 0.94), x, y, 0.8);
    }
    at(g, 7.6, -14.4, -0.5 * looksUp + 0.24 * leaps, 1, () => {
      fill(g, shade, "M-2.6 2 L-.6 -7 C1.6 -9.4 4.4 -8.6 6 -6 L11 -2.4 C11.4 -.8 10 0 8.6 -.2 L5 .2 C3.6 1.6 2.4 3 1.6 4 Z M8 -.4 L7 5 L5.6 .2 Z");
      line(g, shade, 1.8, "M1 -7.6 C-1 -14 -7.4 -13.4 -7 -8.4");
      line(g, dye(red, 0.94), 2, "M-2.4 1.6 L2.4 3.6");
      oval(g, pick("#f3d9a6", "#ffd48a"), 4.6, -4.4, 0.95);
    });
  };
  /** The open hand that lifts the goat from below, as dark as the hill: four fingers with light between them, the thumb, and the end of a sleeve. */
  const hand = (g: Pen) => {
    line(g, shade, 2.7, "M-3.8 -2.4 L-6.6 -10.2 M-1.2 -3 L-1.8 -12 M1.6 -3 L3 -11.4 M4 -1.6 L7.4 -8.4");
    line(g, shade, 3.1, "M-3.4 3.4 L-10.4 -1.8");
    fill(g, shade, "M-5.2 -2.6 Q0 -4.6 5.4 -2 C6.2 1 5 3.6 3.2 5.4 V9 H-3 V5.4 C-5 3.6 -6 1 -5.2 -2.6 Z M-6.2 7.4 H6.4 L9.4 40 H-9.4 Z");
    line(g, pick("#efdfbf", "#f4b765"), 0.9, "M-5.6 10.4 H5.8");
  };
  const cloth = (g: Pen, s: number, beat: number) => {
    const { x, y, w, h } = CLOTH;
    g.save();
    g.beginPath();
    g.rect(x, y, w, h);
    g.clip();
    const lit = g.createRadialGradient(MOON, -46, 4, MOON, -46, 62);
    for (const [share, colour] of !burns ? ([[0, "#fbf3e2"], [1, "#efdfbf"]] as const) : light ? ([[0, "#fff0c4"], [0.6, "#ffdb94"], [1, "#f2c47c"]] as const) : ([[0, "#ffe0a0"], [0.6, "#f7bd6c"], [1, "#d8904a"]] as const)) lit.addColorStop(share, colour);
    g.fillStyle = lit;
    g.fillRect(x, y, w, h);
    oval(g, pick("#f3f4f8", "#fff8e4"), MOON, HIGH_MOON, 11.4);
    // It has its spots, as it always has, and is cut from the same leather as everything here.
    for (const [mx, my, r] of [[-4.6, -4, 2.6], [2.4, -6.4, 1.7], [4.8, -0.6, 2.4], [-1.4, 0.6, 1.4]] as const) oval(g, pick("#d9dce6", "#ecd9ae"), MOON + mx, HIGH_MOON + my, r, r * 0.86);
    line(g, pick("rgba(130,136,160,.7)", "rgba(196,120,50,.6)"), 0.9, `M${MOON - 11.4} ${HIGH_MOON} a11.4 11.4 0 1 0 22.8 0 a11.4 11.4 0 1 0 -22.8 0`);
    fill(g, shade, `M${x} ${GROUND} Q16 ${GROUND - 2} 34 ${GROUND} T70 ${GROUND} T${x + w} ${GROUND - 0.6} V-24 H${x} Z`);
    line(g, shade, 1.4, "M8 -30 v-9 M8 -36 l-4 -3 M8 -34 l4 -3");
    for (const [px, py] of [[8, -41], [3.6, -39.6], [12.4, -37.6]] as const) oval(g, dye(deep), px, py, 2.2, 1.5);

    const next = WAY.findIndex(([when]) => when > s);
    const [[from, ax, ay], [to, bx, by]] = [WAY[next - 1], WAY[next]];
    const k = (s - from) / (to - from);
    // Up as fast as it goes at first, and down faster and faster.
    const up = by > ay ? 1 - (1 - k) ** 2 : ay > by ? 1 - k ** 2 : 0;
    const gx = ax + (bx - ax) * (ay === by ? smooth(k) : k);
    const leaps = Math.max(by > ay ? smooth(k * 4) : 0, ay > by ? 1 - smooth((k - 0.8) * 5) : 0);
    // It takes a moment until its legs are in step, and before it stands still again.
    const goes = ay === by && ax !== bx && to - from > 0.5 ? smooth((s - from) / 0.3) * smooth((to - s) / 0.3) : 0;
    const crouches = between(s, 16.6, 17.4, 0.3);
    const shies = between(s, 9, 11.6, 0.4);
    // It does not dare. Then somebody has to help, and it kicks, with its legs away from the hand.
    const helps = between(s, 11, 14, 0.8);
    const shoved = 21 * helps + 0.7 * helps * Math.sin(s * 9);
    at(g, gx, GROUND + 0.4 - 19 * up + 1.4 * crouches - shoved, leaps * (by > ay ? -0.36 * (1 - k) : 0.36 * k) + 0.05 * shies * Math.sin(s * 9), 0.94, () => {
      g.globalAlpha = 1 - helps;
      line(g, shade, 0.7, `M-4 -9 L${-7 + 1.4 * Math.sin(beat * 20)} 34 M4 -9 L${-1 + 1.4 * Math.sin(beat * 20)} 34`);
      g.globalAlpha = 1;
      puppet(g, goes * Math.sin(gx * 0.42), Math.max(leaps, helps * (0.84 + 0.16 * Math.sin(s * 16))), 0.9 * between(s, 8.6, 14, 0.5));
    });
    if (helps > 0) at(g, gx - 1, GROUND + 16 - 8.3 * helps - shoved, 0.05 * Math.sin(s * 5) * helps, 0.95, () => hand(g));
    g.restore();
  };
  const booth = (g: Pen) => {
    const middle = (LEFT + RIGHT_POST) / 2;
    // Under the cloth hangs a red one with a gold edge.
    fill(g, dye(red), `M${LEFT + 3} -24 H${RIGHT_POST - 3} V1 H${LEFT + 3} Z`);
    line(g, dye(deep), 1.1, [0, 1, 2, 3, 4, 5, 6].map((i) => `M${LEFT + 13 + i * 14.4} -19 q1.4 9 0 19`).join(" "));
    line(g, dye(gold), 1.6, `M${LEFT + 4} -19.6 ${Array.from({ length: 13 }, () => "q4 4 8 0").join(" ")}`);
    fill(g, timber, `M${LEFT - 3} 1 V-80 h7 V1 Z M${RIGHT_POST - 4} 1 V-80 h7 V1 Z M${LEFT - 3} -26.6 H${RIGHT_POST + 3} v4.6 H${LEFT - 3} Z M${LEFT - 5} -81 H${RIGHT_POST + 5} v4.6 H${LEFT - 5} Z`);
    fill(g, tiles, `M${LEFT - 18} -81 C${LEFT - 6} -82 ${LEFT + 5} -85 ${LEFT + 12} -92 H${RIGHT_POST - 12} C${RIGHT_POST - 5} -85 ${RIGHT_POST + 6} -82 ${RIGHT_POST + 18} -81 L${RIGHT_POST + 14} -78 H${LEFT - 14} Z`);
    line(g, pick("#788496", "#687590"), 1.1, Array.from({ length: 13 }, (_, i) => `M${middle + (i - 6) * 6.4} -91 L${middle + (i - 6) * 8} -80.6`).join(" "));
    line(g, wood, 2.6, `M${LEFT + 11} -92.4 H${RIGHT_POST - 11}`);
  };

  /** Half an arm of the child on its father's back, which would stand 42 high. */
  const HALF_ARM = 8.8;
  /** Something round in front of the lit cloth: the light comes round it softly from above, whose edge is `r` away from x, y. */
  const against = (g: Pen, ink: string, body: string, [x, y, r]: readonly [number, number, number]) => {
    fill(g, ink, body);
    const glows = g.createRadialGradient(x, y, r * 0.5, x, y, r);
    const light = burns ? pick("255,207,116", "246,189,114") : "190,172,184";
    for (const [share, alpha] of [[0, 0], [0.5, 0.12], [0.8, 0.36], [1, 0.72]] as const) glows.addColorStop(share, `rgba(${light},${alpha})`);
    fill(g, glows, body);
  };
  /** Whoever watches stands before it from behind, dark, with the light along the edge of the hair. */
  const audience = (g: Pen, s: number, breath: number) => {
    const [coat, coatNear, hair] = [pick("#5b4a5e", "#463c54"), pick("#6f5a6c", "#574b64"), pick("#453744", "#3b3145")];
    const [skin, jumper] = [pick("#d9a583", "#94705f"), pick("#c0554a", "#974e50")];
    const cheers = between(s, -0.6, 1.2, 0.4) + smooth((s - 19) / 0.5);
    at(g, STOOL, 0, 0, 0.72, () => {
      line(g, pick("#7a5a48", "#644c48"), 2.4, "M-7 0 L-5.6 -9 M7 0 L5.6 -9");
      fill(g, coat, `M-10 -7 C${-11.6 - breath * 0.3} -17 -8 -24 0 -24.4 C8 -24 ${11.6 + breath * 0.3} -17 10 -7 Q0 -4.6 -10 -7 Z`);
      // Its hands are in its lap, so one sees its elbows.
      for (const [ink, wide] of [[coat, 7], [coatNear, 5.4]] as const) line(g, ink, wide, [-1, 1].map((side) => `M${side * 7.4} -20 L${side * 13} -13 L${side * 8.6} -8`).join(" "));
      at(g, 0, -25, 0.05 + 0.08 * Math.sin((s / ROUND) * 3 * TAU), 1, () => {
        for (const side of [-1, 1]) oval(g, skin, side * 8.4, -7, 1.8, 2.4);
        against(g, hair, "M-8.6 -8 a8.6 8.8 0 1 0 17.2 0 a8.6 8.8 0 1 0 -17.2 0 Z", [0, -5, 12]);
      });
    });
    at(g, FATHER, 0, 0.012 * breath, 1, () => {
      const [trousers, shoe, jumperDark] = [pick("#4f8098", "#46677f"), pick("#e9dfd0", "#aa9da0"), pick("#9c3f37", "#6e3b44")];
      fill(g, pick("#4a3f55", "#3a3248"), "M-6.6 -20 H7 L6.2 -1 H.8 L0 -14 L-1 -1 H-6.4 Z");
      fill(g, hair, "M-7.4 1 V-1.4 Q-7.2 -3.8 -3.8 -3.8 T-.4 -1.4 V1 Z M.4 1 V-1.4 Q.6 -3.8 3.8 -3.8 T7.2 -1.4 V1 Z");
      fill(g, coatNear, "M-10 -13 C-11.8 -28 -11.4 -38.4 -5 -41.4 H4.4 C10.8 -38.4 11.8 -28 10.2 -13 Q0 -10 -10 -13 Z");
      // The head is a little to the left, so that there is room for the other one.
      at(g, -5.4, 0, 0, 1, () => {
        fill(g, skin, "M-2 -40 h6 v-5 h-6 Z");
        for (const side of [-1, 1]) oval(g, skin, side * 7.6, -48.4, 1.7, 2.3);
        fill(g, hair, "M-7.9 -47 C-9 -59.6 9 -59.6 7.9 -47 C7.4 -43.6 4 -42.6 0 -42.6 C-4 -42.6 -7.4 -43.6 -7.9 -47 Z");
        // A knitted hat, so that one head is told from the other.
        against(g, pick("#7f93a8", "#5f6f8a"), "M-8.6 -49.4 C-9.6 -61.4 9.6 -61.4 8.6 -49.4 Q0 -47.4 -8.6 -49.4 Z", [0, -47.6, 11]);
        line(g, pick("#64788d", "#4b5a74"), 2.6, "M-8 -49.8 Q0 -47.8 8 -49.8");
      });
      // His arms reach behind him, and his hands hold it under the knees.
      const holds = ([-1, 1] as const).map((side) => {
        const [shoulder, held]: [Place, Place] = [[side * 9, -36.4], [side * 8, -17.4]];
        return { side, shoulder, held, joint: elbow(shoulder, held, 12.4, [side, 0]) };
      });
      for (const { shoulder, joint } of holds) line(g, coat, 5.6, `M${shoulder.join(" ")} L${joint.join(" ")}`);
      // Its legs go round him on both sides, and swing when the goat flies.
      for (const side of [-1, 1]) {
        line(g, trousers, 5, `M${1 + side * 3} -20.6 L${side * 11.6} -21`);
        at(g, side * 11.8, -21, -side * (0.1 + 0.3 * cheers * (0.5 + 0.5 * Math.sin((s / ROUND) * 35 * TAU + side))), 1, () => {
          line(g, trousers, 4.4, "M0 0 V6.4");
          fill(g, shoe, `M-2.4 8 h4.8 v3 q0 1.8 -2.4 1.8 t-2.4 -1.8 Z`);
        });
      }
      // On his back, one arm round his neck and the other hand on his shoulder; when the goat flies, that one is in the air.
      at(g, 2.4, -21 - 1.2 * cheers, 0.36 + 0.04 * Math.sin((s / ROUND) * 5 * TAU), 1, () => {
        const [round, bent] = [[-16.4, -13.6], elbow([-4, -12.6], [-16.4, -13.6], HALF_ARM, [0, 1])] as const;
        for (const [ink, wide] of [[jumperDark, 5.6], [jumper, 4.2]] as const) line(g, ink, wide, `M-4 -12.6 L${bent.join(" ")} L${round.join(" ")}`);
        oval(g, skin, ...round, 2.2);
        fill(g, jumper, "M-7.4 2 C-8.4 -7 -6.4 -15 0 -15.6 C6.4 -15 8.4 -7 7.4 2 Q0 4.8 -7.4 2 Z");
        // That arm reaches forward, and one sees it from its end.
        const hand = [6.6 + 5.4 * cheers, -15.4 - 12 * cheers] as const;
        const [bendX, bendY] = elbow([5, -12], hand, HALF_ARM * (0.66 + 0.34 * cheers), [1, 0.25 * cheers]);
        for (const [ink, wide] of [[jumperDark, 5.6], [jumper, 4.2]] as const) line(g, ink, wide, `M5 -12 L${bendX} ${bendY} L${hand.join(" ")}`);
        oval(g, skin, ...hand, 2.3);
        at(g, 0, -14, -0.2, 1, () => at(g, 0, 14, 0, 1, () => {
          for (const side of [-1, 1]) oval(g, skin, side * 7.2, -21.6, 1.6, 2.2);
          against(g, hair, "M-7.4 -22.6 a7.4 7.6 0 1 0 14.8 0 a7.4 7.6 0 1 0 -14.8 0 Z", [0, -20, 10.4]);
          for (const side of [-1, 1]) {
            against(g, hair, `M${side * 7 - 3.1} -28.4 a3.1 2.9 0 1 0 6.2 0 a3.1 2.9 0 1 0 -6.2 0 Z`, [side * 7, -27.4, 4]);
            line(g, dye(red), 1.6, `M${side * 4.4 - 1} ${-27.4 - side} l2 ${side * 2}`);
          }
        }));
      });
      for (const { side, joint, held } of holds) {
        line(g, coat, 5.6, `M${joint.join(" ")} L${held.join(" ")}`);
        oval(g, skin, held[0] - side * 1.6, held[1], 2.6, 2.3);
      }
    });
  };

  return {
    nothingFalls: `M${LEFT - 10} -80 H${RIGHT_POST + 10} V1 H${LEFT - 10} Z`,
    beside: {
      view: (g) => {
        behind(g, () => tree(g));
        court(g, { end: "open" });
        booth(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        behind(g, () => ribbons(g, beat));
        cloth(g, t % ROUND, beat);
        // The light comes from behind the cloth, so it lies on the wood round it and on the stones.
        if (!light) shed(g, MOON - 4, -46, 50, 0.3 + 0.02 * Math.sin(beat * 29));
        audience(g, t % ROUND, Math.sin(beat * 15));
      },
    },
  };
};
