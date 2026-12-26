import type { MakeOwnPage } from "../../costume";
import { farAway } from "../../far";
import { elbow } from "../../joints";
import { TAU, seeded, smooth, type Pen } from "../../look";
import { lamplight } from "../../lowSun";
import { oval } from "../../oval";
import { at, fill, line } from "../../pen";
import { people, type Place } from "../../people";
import { inJapan } from "./japan";
import { mossGarden } from "./mossGarden";

/** The one tree, and where its paper lantern hangs. */
const [TREE, LANTERN] = [142, 50];
/** The sleeper: the chin and how far the head lies back, the middle of the belly, and where the two feet are, one on the ground and one over the knee. */
const [CHIN, BACK, BELLY] = [{ x: 65, y: -23 }, 0.92, 35];
const [LOW, HIGH] = [{ knee: [-7, -28], foot: [-19, -4] }, { knee: [3, -36.4], foot: [-26, -29.4] }] as const;
/** How long each half of the arm is. */
const ARM = 13;
/** One breath takes this long. In the minute there is one that is deeper than all the others: when it is drawn, and when it comes out again. */
const [BREATH, DRAWN, BLOWN] = [5, 51.6, 54.6];
/** The page opens when there is a good deal on top already. */
const OPENS = 34;
const PETALS = 14;
/** Two of them come down on the hat, one on its crown and one on its brim. How they lie is said by x, y and a turn, counted from the chin. */
const ON_HAT = [[4, -20.4, 0.5], [12, -8.4, 0.9]] as const;
/** Far away the railway: how high it runs, and where the tunnel begins. */
const [RAILS, TUNNEL] = [-13, -92];

/** Status: asleep under the cherry tree, and nobody knows since when; but one could count the petals. */
export const underThePetals: MakeOwnPage = (look) => {
  const { light } = look;
  const { garden, pick, warm, petal, blossom, lamp, pinks } = mossGarden(look);
  const { burns } = lamplight(look, warm);
  const { skins, head } = people(pick);
  const far = farAway(look, { day: [98, 120, 134], night: [150, 172, 196] });
  const { pale, near, hint, window, behind } = far;
  const { woodDark } = inJapan(look, far);
  const { skin, shade } = skins.warm;
  const [shirt, shirtDark, shirtEdge] = [pick("#9cc0da", "#7599b4"), pick("#7ba4c4", "#5f829c"), pick("#5a83a4", "#46647c")];
  const [straw, bag, bagDark] = [pick("#c49747", "#9b7d4a"), pick("#c08a62", "#94704f"), pick("#98684a", "#74543f")];
  const [trousers, trousersDark, trousersEdge] = [pick("#646c82", "#5f6880"), pick("#4f566a", "#4c546a"), pick("#3d4356", "#363d50")];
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
      fill(g, straw, `M${x - 5.4} 1 V-1.6 H${x + 5.4} V1 Z`);
      line(g, pick("#c3594c", "#a64f45"), 1.5, `M${x - 3} -1.6 Q${x} -6 ${x + 3} -1.6`);
    }
  };

  /** How high the sleeper is at x while breathing in, `full` from 0 to 1: that is where the petals lie. */
  const over = (x: number, full: number) => {
    if (x < 10) return HIGH.foot[1] - 5 + ((x - HIGH.foot[0]) / (HIGH.knee[0] - HIGH.foot[0])) * (HIGH.knee[1] - HIGH.foot[1]);
    const u = (x - 18) / 38;
    return -17 * (1 - u) ** 3 - 3 * (22 + 4 * full) * (1 - u) ** 2 * u - 3 * (28 + 4 * full) * (1 - u) * u ** 2 - 27 * u ** 3;
  };
  /** Where a point of the head is, that is counted from its chin. */
  const onHead = (x: number, y: number): Place => [CHIN.x + x * Math.cos(BACK) - y * Math.sin(BACK), CHIN.y + x * Math.sin(BACK) + y * Math.cos(BACK)];
  const sleeve = (g: Pen, colour: string, edge: string, wide: number, path: string) => {
    line(g, edge, wide + 1.2, path);
    line(g, colour, wide, path);
  };
  /** Comfortably on the back, the head on the bag: one knee is up and the other leg lies over it, the hands are folded on the belly, and the hat is over the eyes. */
  const sleeper = (g: Pen, full: number, hat: number, tips: number, toe: number, blows: number) => {
    fill(g, bagDark, "M66 1 C62 -8 64 -22 72 -24 H92 C100 -22 101 -8 98 1 Z");
    fill(g, bag, "M68 1 C65 -8 67 -20 74 -22 H90 C95 -20 96 -8 94 1 Z");
    line(g, bagDark, 1.4, "M74 -9 H92 M78 -9 V-4 H88 V-9");
    sleeve(g, trousersDark, trousersEdge, 8.6, `M20 -8 L${LOW.knee} L${LOW.foot[0] + 1.6} ${LOW.foot[1] - 3}`);
    fill(g, sock, "M-15 1 Q-12.4 0 -12.8 -4 L-13.4 -7.6 L-20.8 -8.6 Q-22 -4 -29 -3.2 Q-32 -1.6 -30 1 Z");
    sleeve(g, trousers, trousersEdge, 9.4, `M20 -9 L${HIGH.knee} L${HIGH.foot[0] + 3} ${HIGH.foot[1] - 0.8}`);
    // Out of the sock that is in the air looks a toe.
    at(g, ...HIGH.foot, -0.2 + toe, 1, () => {
      fill(g, sock, "M4 -5.6 V4.6 H-3 C-8 4.6 -8.6 -8 -5.4 -13 C-2.6 -15.4 0 -12.4 -1 -6 Z");
      oval(g, skin, -4.4, -13.4, 2.1, 2.9);
    });
    const top = over(BELLY, full);
    // The sleeve on the far side comes over the chest.
    const hands: Place = [BELLY, top - 0.6];
    sleeve(g, shirtDark, shirtEdge, 5.6, `M57 -23.6 L48 ${-27 - 2 * full} L${hands[0] + 3} ${hands[1] - 0.8}`);
    const body = `M14 1 C9 -4 11 -14 18 -17 C${18 + 38 / 3} ${-22 - 4 * full} ${18 + 76 / 3} ${-28 - 4 * full} 56 -27 C66 -27 71 -20 70 -12 L68 1 Z`;
    fill(g, shirt, body);
    // The belt, and the buttons down the middle.
    line(g, trousersEdge, 2.4, "M18.4 -15.6 Q14.6 -8 17 0");
    line(g, shirtEdge, 0.9, `M63 -24 Q58 -23 56 -26`);
    oval(g, skin, hands[0] + 2.4, hands[1] - 0.4, 3.4, 2.7, -0.2);
    const near: Place = [59, -16.4];
    sleeve(g, shirtDark, shirtEdge, 6.6, `M${near} L${elbow(near, [hands[0] + 2, hands[1] + 3.4], ARM, [0, 1])} L${hands[0] + 2} ${hands[1] + 3.4}`);
    oval(g, skin, hands[0] - 0.6, hands[1] + 1.6, 3.6, 3, -0.5);
    line(g, shade, 0.7, `M${hands[0] - 3.6} ${hands[1] + 0.4} q1.4 .2 2.2 1.4 M${hands[0] - 2.2} ${hands[1] - 1.2} q1.4 .4 2 1.6`);
    at(g, CHIN.x, CHIN.y, BACK, 1.06, () => {
      head(g, { skin: skins.warm, hair: "short", ink: pick("#6d6266", "#6b6167") }, { isMerry: true, laughs: 0.1 + 0.3 * tips, says: blows });
      at(g, 0, -7.4 - hat, 0.12 * tips, 1, () => {
        fill(g, felt, "M-10.4 0 C-11.6 -13 -7 -17 -3 -14.6 Q0 -13 3 -14.6 C7 -17 11.6 -13 10.4 0 Z");
        line(g, feltDark, 2.2, "M-10 -4.4 Q0 -2.6 10 -4.4");
        fill(g, feltDark, "M-15.2 -2 C-14 -4 14 -4 15.2 -2 C15.6 .6 8 1.7 0 1.7 C-8 1.7 -15.6 .6 -15.2 -2 Z");
      });
    });
  };

  const places = Array.from({ length: PETALS }, (_, i) => {
    const onHat = i % 7 === 3 ? ON_HAT[(i - 3) / 7] : undefined;
    // The others lie on the chest, in the lap and on the leg that is over the knee, and none on the hands.
    const x = onHat ? onHead(onHat[0], onHat[1])[0] : i % 4 === 2 ? -20 + q() * 20 : i % 2 ? 21 + q() * 7 : 44 + q() * 11;
    return { x, onHat, lands: 1.4 + (i / PETALS) * (DRAWN - 4) + q() * 0.8, from: x + 16 + q() * 26, turn: onHat ? onHat[2] : (q() - 0.5) * 1.4, long: 4.6 + q() * 1.6, deep: q() * 4 };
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

        for (const { x, onHat, lands, from, turn, long, deep: lies } of places) {
          // It comes down out of the tree, lies there, and is blown away with all the others.
          const falls = Math.min(1, Math.max(0, (s - lands + 2.6) / 2.6));
          const gone = Math.max(0, s - BLOWN - 0.1 - lies * 0.04);
          if (falls <= 0 || gone > 2.6) continue;
          const y = onHat ? onHead(onHat[0], onHat[1] - hat)[1] : over(x, full) + 0.3 * lies;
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
