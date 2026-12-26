import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { people, type Place } from "../../people";
import { inJapan } from "./japan";
import { mossGarden } from "./mossGarden";

/** The one tree, and where its paper lantern hangs. */
const [TREE, LANTERN] = [142, 50];
/** The head of the sleeper on its pillow, the middle of the belly, and the foot with the hole in its sock. */
const [HEAD, BELLY, FOOT] = [74, 30, -44];
/** One breath takes this long. In the minute there is one that is deeper than all the others: when it is drawn, and when it comes out again. */
const [BREATH, DRAWN, BLOWN] = [5, 51.6, 54.6];
/** The page opens when there is a good deal on top already. */
const OPENS = 34;
const PETALS = 30;
/** Only three of them come down on the hat, each to a place of its own, or they would look like eyes: on its crown, at the back of its brim, and half over the edge. How they lie is said by x, y and a turn. */
const ON_HAT = [[70, -31.4, -0.2], [86, -19.8, 0.24], [59.4, -16.6, 1.1]] as const;
/** Far away the railway: how high it runs, and where the tunnel begins. */
const [RAILS, TUNNEL] = [-13, -92];

/** Status: asleep under the cherry tree, and nobody knows since when; but one could count the petals. */
export const underThePetals: MakeOwnPage = (look) => {
  const { light } = look;
  const { garden, pick, warm, petal, blossom, lamp, pinks } = mossGarden(look);
  const { burns } = lamplight(look, warm);
  const { skins, dark, mouthInk } = people(pick);
  const far = farAway(look, { day: [98, 120, 134], night: [150, 172, 196] });
  const { pale, near, hint, window, behind } = far;
  const { woodDark } = inJapan(look, far);
  const { skin, shade, blush } = skins.warm;
  const [shirt, shirtDark] = [pick("#8fb4d0", "#6f93ae"), pick("#6f98b8", "#587a94")];
  const [wool, woolDark] = [pick("#e0b566", "#b8965c"), pick("#c49747", "#9b7d4a")];
  const [trousers, trousersDark] = [pick("#5b6274", "#5a6278"), pick("#4a5062", "#4a5166")];
  const [felt, feltDark] = [pick("#6f8a5c", "#617a54"), pick("#4f6a42", "#48603f")];
  const [sock, bark] = [pick("#f3efe6", "#d2ccc1"), pick("#8a6456", "#6f5650")];

  /** Hills, one behind the other and each a little further off, with wild cherry trees in the woods; and the railway that goes round them and then through. */
  const hills = (g: Pen) => {
    fill(g, pale, "M-314 0 C-300 -22 -288 -58 -262 -61 C-234 -62 -216 -40 -184 -36 C-160 -33 -140 -42 -118 -39 C-88 -34 -70 -12 -34 0 Z");
    fill(g, pale, "M-330 0 C-300 -14 -270 -36 -238 -36 C-204 -36 -180 -22 -150 -22 C-120 -22 -110 -32 -88 -31 C-62 -30 -52 -12 -16 0 Z");
    fill(g, pale, "M130 0 C160 -10 180 -34 212 -36 C222 -36 230 -34 240 -30 V0 Z");
    const pink = hint(pinks.b, light ? 0.42 : 0.26);
    for (const [x, y, r] of [[-252, -27, 5], [-241, -29, 6], [-229, -26, 4], [-196, -24, 4.4], [-74, -23, 5], [-65, -21, 4], [-268, -50, 3.4], [-260, -53, 4], [206, -26, 5], [216, -24, 4]] as const) oval(g, pink, x, y, r, r * 0.76);
    // The line runs on a low bridge, and into the hill.
    fill(g, near, `M-340 ${RAILS} H${TUNNEL} v2.4 H-340 Z`);
    line(g, near, 2, Array.from({ length: 11 }, (_, i) => `M${-326 + i * 22} ${RAILS + 2} V0`).join(" "));
    fill(g, near, `M${TUNNEL} 0 V${RAILS - 8} C${TUNNEL} ${RAILS - 17} ${TUNNEL + 13} ${RAILS - 17} ${TUNNEL + 13} ${RAILS - 8} V0 Z`);
  };
  /** The train has one carriage, and it is on its way for as long as somebody sleeps: there, and after a while back again. */
  const train = (g: Pen, t: number) => {
    const goes = t < 30 ? t / 24 : (54 - t) / 24;
    if (goes <= 0 || goes >= 1) return;
    g.save();
    g.beginPath();
    g.rect(-340, -60, TUNNEL + 341, 60);
    g.clip();
    at(g, -340 + 292 * goes, RAILS - 0.6, 0, 1, () => {
      const green = hint([92, 150, 122], 0.5);
      fill(g, green, "M-19 -2 V-13 Q-19 -15 -17 -15 H17 Q19 -15 19 -13 V-2 Z");
      fill(g, near, "M-15 -2 h7 v2.4 h-7 Z M8 -2 h7 v2.4 h-7 Z M-17 -16.4 H17 V-15 H-17 Z");
      fill(g, burns ? window(warm, 0.62) : hint([255, 255, 255], 0.8), "M-16 -12.4 h6 v5 h-6 Z M-7.4 -12.4 h6 v5 h-6 Z M1.4 -12.4 h6 v5 h-6 Z M10 -12.4 h6 v5 h-6 Z");
    });
    g.restore();
  };

  const q = seeded(77);
  /** The clouds of the crown, from behind to the front. */
  const CLOUDS = [[TREE - 52, -70, 26, 14], [TREE + 50, -66, 28, 15], [TREE - 24, -78, 27, 16], [TREE + 26, -80, 28, 14], [TREE - 34, -60, 22, 11], [TREE + 30, -60, 26, 13], [TREE, -72, 26, 15]] as const;
  const flowers = Array.from({ length: 40 }, (_, i) => {
    const [x, y, rx, ry] = CLOUDS[i % CLOUDS.length];
    const [turn, out] = [q() * TAU, Math.sqrt(q()) * 0.86];
    return [x + Math.cos(turn) * rx * out, y + Math.sin(turn) * ry * out, 3.2 + q() * 2, q() * 6] as const;
  });
  const tree = (g: Pen) => {
    fill(g, bark, `M${TREE - 13} 1 C${TREE - 6} -6 ${TREE - 7} -26 ${TREE - 5} -36 C${TREE - 12} -48 ${TREE - 34} -52 ${TREE - 50} -64 L${TREE - 47} -67 C${TREE - 30} -58 ${TREE - 10} -56 ${TREE - 1} -46 C${TREE + 6} -56 ${TREE + 20} -60 ${TREE + 34} -68 L${TREE + 38} -65 C${TREE + 22} -54 ${TREE + 10} -46 ${TREE + 6} -34 C${TREE + 5} -20 ${TREE + 6} -6 ${TREE + 14} 1 Z`);
    line(g, woodDark, 1.1, `M${TREE - 2} -8 q3 -5 1 -10 M${TREE + 2} -20 q1 -5 -1 -9 M${TREE - 3} -28 q2 -3 1 -6`);
    // One long branch goes out to the left, and that is where the lantern hangs.
    line(g, bark, 3.4, `M${TREE - 46} -64 Q${LANTERN + 24} -74 ${LANTERN - 6} -73`);
    CLOUDS.forEach(([x, y, rx, ry], i) => oval(g, i % 2 ? pick("#f3bccd", "#9c6a80") : pick("#f8cfdc", "#b07c92"), x, y, rx, ry));
    for (const [x, y, rx, ry] of [[LANTERN + 16, -75, 14, 7], [LANTERN - 6, -74, 7, 4.4]] as const) oval(g, pick("#f8cfdc", "#b07c92"), x, y, rx, ry);
    for (const [x, y, r, turn] of flowers) blossom(g, x, y, r, turn, 1, light ? 1 : 0.86);
    for (const [x, r, turn] of [[LANTERN + 22, 4.4, 1], [LANTERN + 11, 3.8, 2], [LANTERN - 6, 3.6, 4]] as const) blossom(g, x, -75, r, turn, 1, light ? 1 : 0.86);
  };
  /** Straw sandals, side by side, as they stand before a door. */
  const sandals = (g: Pen) => {
    for (const x of [-78, -66]) {
      fill(g, woolDark, `M${x - 5.4} 1 V-1.6 H${x + 5.4} V1 Z`);
      line(g, pick("#c3594c", "#a64f45"), 1.5, `M${x - 3} -1.6 Q${x} -6 ${x + 3} -1.6`);
    }
  };

  /** How high the sleeper is at x while breathing in, `full` from 0 to 1: that is where the petals lie. */
  const over = (x: number, full: number) => {
    if (x > 4) return -14 - (10 + 5 * full) * Math.sin((Math.PI * (x - 2)) / 58) ** 0.8;
    if (x > -20) return -28 + Math.abs(x + 8) * 0.9;
    return -8;
  };
  /** Large, on the back, one knee up, a woollen band round the belly to keep it warm, and the hat on the face. */
  const sleeper = (g: Pen, full: number, hat: number, tips: number, toe: number, blows: number) => {
    // What was a jacket is a pillow.
    fill(g, trousersDark, `M${HEAD - 12} 1 C${HEAD - 16} -5 ${HEAD - 8} -8 ${HEAD} -7 C${HEAD + 12} -9 ${HEAD + 22} -5 ${HEAD + 17} 1 Z`);
    line(g, trousers, 1.2, `M${HEAD - 8} -3 Q${HEAD + 4} -6 ${HEAD + 14} -2.4`);
    line(g, trousersDark, 9, "M10 -7 L-8 -23 L-18 -5");
    fill(g, sock, "M-22 1 V-6 h8 l1 2.6 q0 4 -3 4.4 Z");
    line(g, trousers, 10, `M12 -6 L${FOOT + 12} -5`);
    // Out of the sock looks a toe.
    fill(g, sock, `M${FOOT + 8} -10 V.6 H${FOOT + 1} C${FOOT - 4} .6 ${FOOT - 4} -14 ${FOOT} -16 C${FOOT + 4} -17 ${FOOT + 5} -12 ${FOOT + 8} -10 Z`);
    at(g, FOOT + 0.4, -13.4, toe, 1, () => oval(g, skin, 0, -2.4, 2.2, 3));
    // Of the face one sees no more than the ear, but for the one moment when the hat is in the air.
    fill(g, shade, `M${HEAD - 16} -4 h10 v-9 h-10 Z`);
    oval(g, skin, HEAD, -13, 11, 9.6);
    oval(g, skin, HEAD - 3.4, -22.6, 1.8, 2.2);
    oval(g, blush, HEAD - 3, -16, 2, 1.5);
    line(g, dark, 1.1, `M${HEAD - 0.6} -19.6 q1.6 1.4 3 .2`);
    oval(g, mouthInk, HEAD - 8.6, -18.4, 1.2 + 0.4 * blows, 1 + 0.9 * blows, -0.7);
    fill(g, pick("#6d6266", "#6b6167"), `M${HEAD + 2} -22.4 C${HEAD + 12} -23 ${HEAD + 14} -8 ${HEAD + 6} -4 C${HEAD + 2} -4 ${HEAD + 4} -10 ${HEAD + 1} -14 Z`);
    oval(g, skin, HEAD + 1.4, -10.6, 2.2, 3);
    line(g, shade, 0.8, `M${HEAD + 1} -12 q1.6 1 .4 3`);
    const top = -24 - 5 * full;
    const body = `M4 1 C0 -6 2 -13 9 -16 C16 ${top - 1} 24 ${top - 1.4} 32 ${top - 0.6} C44 ${top + 1} 52 -17 61 -14 C66 -10 66 -2 63 1 Z`;
    fill(g, shirt, body);
    g.save();
    g.clip(new Path2D(body));
    fill(g, wool, `M11 4 C6 -10 8 -30 14 -34 H46 C42 -24 42 -8 47 4 Z`);
    line(g, woolDark, 1, `M17 -34 Q11 -14 15 4 M23 -34 Q18 -14 21 4 M29 -34 Q25 -14 28 4 M35 -34 Q32 -14 35 4 M41 -34 Q38 -14 41 4`);
    g.restore();
    // One hand on the belly goes up and down with it.
    line(g, shirtDark, 7, `M58 -10 L47 -5 L${BELLY + 9} ${top + 7}`);
    oval(g, skin, BELLY + 5, top + 4, 3.6, 3);
    at(g, HEAD + 10, -17 - hat, 0.05 + tips, 1, () => {
      fill(g, felt, "M-23 -1.6 C-24 -14 -18 -14 -12 -12 C-6 -14.6 2 -13 1 -1.6 Z");
      fill(g, feltDark, "M-23.4 -5 H1.2 V-1 H-23.4 Z M-30 -.6 Q-11 -4 9 -.6 Q-11 2.6 -30 -.6 Z");
    });
  };

  const places = Array.from({ length: PETALS }, (_, i) => {
    const onHat = i % 10 === 5 ? ON_HAT[(i - 5) / 10] : undefined;
    // Most of the others where there is most of the sleeper.
    const [x, high] = [onHat ? onHat[0] : i % 6 === 2 ? -36 + q() * 30 : 8 + q() * 46, onHat?.[1]];
    return { x, high, lands: 1.4 + (i / PETALS) * (DRAWN - 4) + q() * 0.8, from: x + 16 + q() * 26, turn: onHat ? onHat[2] : (q() - 0.5) * 1.4, long: 4.6 + q() * 1.6, deep: q() * 4 };
  });

  return {
    beside: {
      view: (g) => {
        behind(g, () => hills(g));
        garden(g);
        tree(g);
        sandals(g);
      },
      moves: (g, t) => {
        const beat = (t / 60) * TAU;
        const s = (t + OPENS) % 60;
        behind(g, () => train(g, (t + 14) % 60));
        at(g, LANTERN, -72, 0.05 * Math.sin(beat * 13), 1, () => {
          line(g, woodDark, 0.8, "M0 0 V4");
          at(g, 0, 3.4, 0, 1, () => lamp(g, 42));
        });
        // In, and slowly out. The deep one takes all of it at once.
        const p = (s % BREATH) / BREATH;
        const calm = s < DRAWN - 1.6 ? 1 : smooth((s - BLOWN - 2.4) / 1.6);
        const deep = smooth((s - DRAWN) / 2.6) * (1 - smooth((s - BLOWN) / 0.5));
        const full = calm * smooth(p / 0.42) * (1 - smooth((p - 0.46) / 0.54)) + 1.9 * deep;
        const blows = smooth((s - BLOWN) / 0.25) * (1 - smooth((s - BLOWN - 0.8) / 0.9));
        const hat = 1.4 * calm * smooth((p - 0.46) / 0.2) * (1 - smooth((p - 0.8) / 0.2)) + 17 * blows - 0.8 * deep;
        sleeper(g, full, hat, 0.12 * hat * 0.2 + 0.5 * blows, 0.24 * Math.sin(s * 5) * smooth((s % 20) - 6) * (1 - smooth((s % 20) - 9)), blows);

        for (const { x, high, lands, from, turn, long, deep: lies } of places) {
          // It comes down out of the tree, lies there, and is blown away with all the others.
          const falls = Math.min(1, Math.max(0, (s - lands + 2.6) / 2.6));
          const gone = Math.max(0, s - BLOWN - 0.1 - lies * 0.04);
          if (falls <= 0 || gone > 2.6) continue;
          const y = high === undefined ? over(x, full) + lies * (x < -18 ? 0.3 : 0.9) : high - hat;
          const up = 1 - Math.exp(-gone * 2);
          const place: Place = [from + (x - from) * falls + 7 * Math.sin(falls * 9 + lies) * (1 - falls) + (x - BELLY - 20) * 0.5 * up - 12 * gone, -60 + (y + 60) * falls - (24 + 7 * lies) * up + 5 * gone * gone];
          g.globalAlpha = smooth(falls * 6) * (1 - smooth((gone - 1.4) / 1.2));
          petal(g, ...place, turn + (1 - falls) * 4 + gone * 2, long, falls < 1 || gone > 0 ? 0.6 + 0.4 * Math.sin(s * 3 + lies) : 0.7);
        }
        g.globalAlpha = 1;
      },
    },
  };
};
