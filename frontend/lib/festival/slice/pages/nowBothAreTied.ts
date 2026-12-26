import type { MakeOwnPage } from "../../costume";
import { TAU, smooth, type Pen } from "../../look";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { mix, type Place } from "../../people";
import { blinks, momentOf } from "../../small";
import { hands } from "./hands";
import type { Limb } from "../../outlined";
import { holidays } from "./holidays";
import { neighbours, type Neighbour } from "./neighbours";

type Figure = readonly Place[];
/** So many places are between two hands. */
const N = 30;
/** A line through some places, cut into `N` pieces of its own. */
const cut = (corners: Figure): Figure => Array.from({ length: N }, (_, i) => {
  const u = (i / N) * (corners.length - 1);
  const n = Math.floor(u);
  return mix(corners[n], corners[n + 1], u - n);
});
/** The string from hand to hand, all the way round: from the upper left one over the upper right and the lower right to the lower left. So it stays in the hands whatever becomes of it. */
const round = (top: Figure, right: Figure, bottom: Figure, left: Figure): Figure => [...cut([[0, 0], ...top, [1, 0]]), ...cut([[1, 0], ...right, [1, 1]]), ...cut([[1, 1], ...bottom, [0, 1]]), ...cut([[0, 1], ...left, [0, 0]])];
/** What is within: a line that goes to and fro, cut into as many pieces. */
const within = (corners: Figure): Figure => Array.from({ length: 4 * N }, (_, i) => {
  const u = (i / (4 * N)) * corners.length;
  const n = Math.floor(u);
  return mix(corners[n], corners[(n + 1) % corners.length], u - n);
});
const RING = round([[0.5, 0.1]], [], [[0.5, 0.9]], []);
/** What becomes of the string, from hand (0) to hand (1) and from the upper line (0) down to the lower one (1): the frame, and what is in it. */
const BRIDGE: readonly [Figure, Figure] = [round([[0.5, 0.02]], [], [[0.86, 0.72], [0.68, 0.48], [0.5, 0.4], [0.32, 0.48], [0.14, 0.72]], []), within([[0, 0], [0.14, 0.72], [0.2, 0], [0.32, 0.48], [0.4, 0], [0.5, 0.4], [0.6, 0], [0.68, 0.48], [0.8, 0], [0.86, 0.72], [1, 0], [0.5, 0.02]])];
const RIVER: readonly [Figure, Figure] = [round([[0.17, 0.16], [0.34, 0], [0.5, -0.1], [0.67, 0.08], [0.84, 0.16]], [], [[0.84, 1.14], [0.67, 1.08], [0.5, 0.9], [0.34, 1], [0.17, 1.14]], []), within([[0, 0.34], [0.17, 0.5], [0.34, 0.34], [0.5, 0.24], [0.67, 0.4], [0.84, 0.5], [1, 0.34], [1, 0.67], [0.84, 0.82], [0.67, 0.74], [0.5, 0.57], [0.34, 0.67], [0.17, 0.82], [0, 0.67]])];
/** Four diamonds in a row: the line goes up and down to the other hand, and down and up on its way back. */
const LADDER: readonly [Figure, Figure] = [round([[0.5, 0.03]], [], [[0.5, 0.97]], []), within(Array.from({ length: 16 }, (_, i): Place => [i < 8 ? i / 8 : 2 - i / 8, [0.5, 0.02, 0.5, 0.98][i % 4]]))];
/** Nobody has ever made this one on purpose: loops everywhere, over the hands too. */
const muddle = (figure: Figure, late: number): Figure => figure.map(([x, y], i) => {
  const a = (i / N) * TAU;
  const much = Math.abs(Math.sin(a / 2)) ** 0.5;
  return [x + much * 0.36 * Math.sin(a * 1.5 + late), y + much * 0.62 * Math.cos(a * 2 + late * 2)];
});
/** One after the other: the ladder, a ring again, a bridge, a river, the wrong place taken hold of, and what comes out when both pull. */
const FIGURES: readonly (readonly [Figure, Figure])[] = [LADDER, [RING, RING], BRIDGE, RIVER, [muddle(RIVER[0], 0.6), muddle(RIVER[1], 2.4)], LADDER];
const CHANGES = [2.4, 4.6, 8.8, 12.2, 17];

/** Where the two kneel, how large they are, and where their hands are, seen from themselves: the upper one and the lower one, when they play and when they are tied. */
const [LEFT, RIGHT, SIZE] = [56, 154, 1.32];
const PLAYING: readonly Place[] = [[17.5, -44], [16.5, -24]];
const TIED: readonly Place[] = [[21, -42], [20.5, -27]];
/** Half an arm. */
const UPPER = 11.5;
/** How large a hand is, and so much of it is before its wrist. */
const HAND = 0.48;
const FINGERS = 23 * HAND;

/** Graph: a string goes from hand to hand and becomes a ladder, a bridge, a river. Then one of the two takes hold of it in the wrong place, and both are tied. */
export const nowBothAreTied: MakeOwnPage = (look) => {
  const kit = holidays(look);
  const { ink, light, wash, soft, inked, pipe, arm, reach, shine, glass, skins, pick, pale, near, hint, behind } = kit;
  const { pinches } = hands(kit);
  const { front } = neighbours(kit);
  const wood = wash(ink.wood, 0.6, 0.6);
  const string = pick("#d9443f", "#ff6f62");
  const two: readonly { who: Neighbour; shirt: string; low: string; isSkirt?: boolean }[] = [
    { who: { skin: skins.fair, hair: "bob", ink: pick("#3f3a48", "#5d5872") }, shirt: wash(ink.yellow), low: wash([92, 128, 176]), isSkirt: true },
    { who: { skin: skins.tan, hair: "crop", ink: pick("#4b3a34", "#6d5f62") }, shirt: wash(ink.teal, 0.8, 0.7), low: wash([190, 170, 140]) },
  ];
  const drawString = (g: Pen, places: Figure) => line(g, string, 1.7, `M${places.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}Z`);

  return {
    beside: {
      view: (g) => {
        behind(g, () => {
          // The wall of the garden with its little roof, the trees of the neighbours, and a blind.
          for (const [x, y, r] of [[-256, -50, 24], [-226, -56, 20], [-120, -48, 18], [-96, -54, 22]] as const) oval(g, pale, x, y, r, r * 0.8);
          fill(g, near, "M-330 0V-34H-44V0Z");
          fill(g, near, "M-330 -34L-326 -42H-40L-36 -34Z");
          fill(g, pale, "M-206 -96H-134V-20H-206Z");
          line(g, near, 1, Array.from({ length: 18 }, (_, i) => `M-206 ${-92 + i * 4}H-134`).join(""));
          line(g, near, 1.6, "M-190 -96V-20M-150 -96V-20");
          fill(g, near, "M-330 -101H-36V-96H-330Z");
        });
        // The veranda, and a lamp of paper on it.
        inked(g, wood, "M-66 -6H234V0H-66Z", 1);
        line(g, soft, 0.6, "M-66 -3H234M-30 -6V-3M24 -3V0M66 -6V-3M112 -3V0M150 -6V-3M196 -3V0");
        shine(g, -28, -24, 62, -6);
        inked(g, glass(pick("#fffdf6", "#fffdf6"), "#ffe3a8"), "M-37 -40H-19V-10H-37Z", 0.8);
        line(g, soft, 0.7, "M-28 -40V-10M-37 -30H-19M-37 -20H-19");
        inked(g, wash(ink.wood, 0.92, 0.8), "M-39 -42.4H-17V-39.6H-39ZM-39 -11H-17V-8.6H-39ZM-38 -8.6H-35V-6H-38ZM-21 -8.6H-18V-6H-21Z", 0.7);
      },
      moves: (g, t) => {
        const often = (times: number, late = 0) => Math.sin((t / 60) * TAU * times + late);
        const s = t % 20;
        behind(g, () => at(g, -86, -96, 0.05 * often(9), 1, () => {
          line(g, near, 1, "M0 0V13");
          fill(g, hint(ink.sea, light ? 0.34 : 0.5), "M-7.4 22.6Q-9 12.6 0 12.4Q9 12.6 7.4 22.6Z");
          at(g, 0, 22, 0.16 * often(9, -0.7), 1, () => { line(g, near, 0.9, "M0 -6V12"); fill(g, hint(ink.red, 0.36), "M-3 12H3V28H-3Z"); });
        }));

        const change = CHANGES.map((when) => smooth((s - when) / 0.9));
        const now = change.reduce((sum, k) => sum + k, 0);
        const tied = smooth((s - 12) / 0.9) * (1 - smooth((s - 16.6) / 1));
        const pulls = momentOf(s, [13.1], 0.5, 0.2) + momentOf(s, [16.4], 0.5, 0.2);
        // First they look at it, then at each other, and then there is no help for it.
        const meets = momentOf(s, [14], 2.3, 0.35);
        const laughs = momentOf(s, [14.8], 1.7, 0.3);
        // While one takes it from the other, all four hands come nearer.
        const takes = change.slice(0, 4).reduce((sum, k) => sum + Math.sin(k * Math.PI), 0);

        const tips: Place[] = [];
        for (const [i, { who, shirt, low, isSkirt }] of two.entries()) {
          const [x0, way] = i ? [RIGHT, -1] : [LEFT, 1];
          const lean = 0.1 + 0.14 * tied - 0.07 * pulls + 0.05 * takes + 0.012 * often(9 + i * 2, i);
          // Both are drawn looking to the right, and the other one is turned round.
          const [hipX, hipY] = [-4 * SIZE, -9.4 * SIZE - 6];
          const above = ([x, y]: Place): Place => [hipX + SIZE * (x * Math.cos(lean) - y * Math.sin(lean)), hipY + SIZE * (x * Math.sin(lean) + y * Math.cos(lean))];
          const limbs = PLAYING.map((free, n): Limb => {
            const [x, y] = mix(free, TIED[n], tied);
            const to: Place = [x - 5 * pulls + 4 * takes + 0.6 * often(10 + n + i * 3, n) + 0.8 * laughs * Math.sin(s * 24 + n), y + (n ? -2.4 : 2.4) * takes + 0.6 * often(8 + n, i * 2) + 0.9 * laughs * Math.cos(s * 21 + n * 2)];
            return { from: above(n ? [0.6, -13.4] : [3.4, -14]), to, half: UPPER, bends: [-0.1, 1] };
          });
          // A hand is where the arm ends, and that is not always where it would like to be.
          const wrists = limbs.map((limb) => reach(limb)[1]);
          const turns = [0.05, -0.12];
          wrists.forEach(([x, y], n) => tips.push([x0 + way * (x + FINGERS * Math.cos(turns[n])), y + FINGERS * Math.sin(turns[n])]));
          const reaches = (n: 0 | 1) => arm(g, limbs[n], who.skin.skin, { colour: shirt, share: 0.62, wide: 8.4 }, undefined, 5.2);
          const holds = (n: 0 | 1) => at(g, ...wrists[n], turns[n], HAND, () => pinches(g, who.skin));
          at(g, x0, 0, 0, 1, () => {
            g.scale(way, 1);
            reaches(0); holds(0);
            at(g, 0, -6, 0, SIZE, () => {
              pipe(g, who.skin.skin, 5, "M10 -3L-11 -3", 1.4);
              inked(g, who.skin.skin, "M-9 -5.2Q-16 -6.4 -16.6 -2Q-15 .2 -9 -.2Z", 0.7);
              if (isSkirt) inked(g, low, "M-10 -14H4Q12 -9 14 -4Q14.6 -1.4 12 -1H-11Q-14 -6 -10 -14Z", 0.8);
              else pipe(g, low, 8.6, "M-5 -8.4L8 -5.6", 1.5);
            });
            at(g, hipX, hipY, lean, SIZE, () => {
              inked(g, who.skin.shade, "M-1.8 -20.4H3.6V-15Q1 -13.4 -1.8 -15Z", 0);
              inked(g, shirt, "M-6.6 2Q-8.6 -8 -7 -14Q-5.6 -17.4 -1.6 -17.6H3.2Q6.4 -17.4 7 -13.6Q8 -6 6.4 2Q0 3.6 -6.6 2Z", 0.8);
            });
            const [nx, ny] = above([1.4 + 1.6 * tied, -27.4]);
            at(g, nx, ny + 0.9 * laughs * Math.sin(s * 20), lean * 0.3 + 0.03 * often(7, i * 2), 1.36, () => front(g, who, {
              turn: 0.92, down: 1.3 - 2.1 * meets, open: blinks(t, 8 + i * 2.6), laughs: Math.max(laughs, 0.45 * momentOf(s, [0.1, 5.7, 9.9], 1.6, 0.3), s > 17.4 || s < 1.4 ? 0.5 : 0), says: 0.8 * momentOf(s, [12.8], 1.4, 0.2), brows: 0.9 * tied, isMerry: laughs > 0.6,
            }));
            reaches(1); holds(1);
          });
        }

        // The string between the four hands.
        const [tl, bl, tr, br] = tips;
        for (const which of [0, 1] as const) {
          const n = Math.min(FIGURES.length - 2, Math.floor(now));
          drawString(g, FIGURES[n][which].map((from, i) => {
            const [u, v] = mix(from, FIGURES[n + 1][which][i], now - n);
            const [x, y] = mix(mix(tl, tr, u), mix(bl, br, u), v);
            return [x + laughs * Math.sin(s * 22 + i * 0.3), y + 0.5 * often(16, u * 6)];
          }));
        }
      },
    },
  };
};
