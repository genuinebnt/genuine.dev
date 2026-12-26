import { haze, seeded, type Look, type Pen, type Rgb } from "../../look";
import { lamplight } from "../../lowSun";
import { at, dayOrNight, fill, line } from "../../pen";
import { RIGHT } from "../../vista";
import { lunarInks } from "../inks";
import { lanterns } from "../lantern";
import { plum } from "../plum";

/** Something that stands in the court: where, and how large, from 0 to 1. What is smaller is further off and paler. `side` -1 turns it round. */
export type Post = readonly [x: number, size: number, side?: 1 | -1];
/** Where nothing else is any more, a few of them go on, lower and lower, and then there is only the page. Each picture has one of these three ends. */
const LAST: readonly { trees: readonly Post[]; poles: readonly Post[] }[] = [
  { trees: [[-296, 0.78, -1], [-436, 0.5]], poles: [[-374, 0.62]] },
  { trees: [[-392, 0.56]], poles: [[-286, 0.76, -1]] },
  { trees: [[-262, 0.82], [-318, 0.66, -1]], poles: [] },
];
/** So far to the left the stones lie, and every so often there is a joint. */
const [COURT_ENDS, JOINT] = [-484, 22];

/** What the quiet pictures have in common: they stand on a thin line of stone between a plum tree in flower and a lantern on a pole, and the page is their sky. */
export function quietCourt(look: Look) {
  const { light, tone } = look;
  const inks = lunarInks(look);
  const { red, deep, gold, lamp, bark } = inks;
  const { twig, petal, flower } = plum(look);
  const { shape } = lanterns(look);
  const pick = dayOrNight(look);
  const { burns, shed, glass } = lamplight(look, lamp);
  /** An ink as things are painted with it here, `much` of it. */
  const dye = (ink: Rgb, much = 1) => tone(Math.min(1, (light ? 0.9 : 0.8) * much), ink);
  const wood = pick("#8a5f45", "#6d5145");
  const gilt = pick("#c8963c", "#d6aa5e");
  const dark = pick("#3a2c30", "#211a20");

  /** An old plum tree, 74 high, that turns at every joint. */
  const plumTree = (g: Pen, seed: number) => {
    const open: [number, number][] = [];
    const bough = (x: number, y: number, turn: number, long: number, k: number, w = 1.9) => twig(g, x, y, turn, long, seed + k, { R: 3.5, w, many: 0.9, open });
    bough(2, -27, -0.42, 24, 3, 1.6);
    bough(-3, -21, -2.62, 28, 2);
    fill(g, tone(light ? 0.84 : 0.4, bark), "M-5 1 C-3 -5 -5.6 -12 -4 -19 C-2.6 -25 2.6 -28 3 -35 C3.2 -40 -.6 -44 -2 -50 L.2 -50.6 C2.4 -45 7 -41 6.8 -34 C6.6 -27 1.6 -24 1 -18 C.4 -11 3.4 -6 5.4 1 Z");
    bough(-1, -49, -2.08, 27, 1);
    bough(5, -38, -0.86, 32, 4);
  };
  /** A lantern as the kit of the theme has it, its middle at x, y. */
  const silk = (g: Pen, x: number, y: number, size: number, lit = burns ? 1 : 0, sway = 0) => at(g, x, y, sway, size, () => shape(g, lit, sway));
  /** A lantern on a pole 72 high, its foot at 0, 0. It hangs at the right, and only one in a picture is `lit`. */
  const lanternPole = (g: Pen, lit = false) => {
    fill(g, pick("#a9adb8", "#4d556c"), "M-4.6 1 L-3.2 -4 H3.2 L4.6 1 Z");
    line(g, wood, 2.2, "M0 -3 V-70");
    line(g, wood, 1.6, "M-3 -66 H11 Q14 -66 14 -69 M0 -56 Q1 -65 8 -66");
    line(g, dye(deep), 0.7, "M10 -66 V-60");
    if (lit) shed(g, 10, -50, 40, 0.46);
    silk(g, 10, -50.4, 1, burns && lit ? 1 : 0);
  };
  /** Petals that have come down on the stones, `n` of them round `x`. */
  const petals = (g: Pen, x: number, w: number, n: number) => {
    const q = seeded(Math.round(x) + 900);
    for (let i = 0; i < n; i++) petal(g, x + (q() + q() - 1) * w * 0.5, -0.4 - q(), q() * 3, 3.4, 0.5, 1, i);
  };
  /** The red paper of firecrackers. Nobody sweeps it up on the first day: that would sweep the luck away. */
  const redPaper = (g: Pen, x: number, w: number, n: number) => {
    const q = seeded(Math.round(x) + 300);
    for (let i = 0; i < n; i++) at(g, x + (q() + q() - 1) * w * 0.5, -0.4 - q(), (q() - 0.5) * 1.6, 0.8 + q() * 0.5, () => fill(g, dye(i % 5 === 2 ? gold : red), "M-1.7 -.7 L1.5 -.9 L1.7 .6 L-1.4 .7 Z"));
  };
  /** The court itself: draw it first, with what stands in the picture beside its thing: `trees`, and `lit`, the one lantern that burns if nothing else does. `end` is how it goes on at the far left; it is "open" where something lies behind the picture that goes on instead. */
  const court = (g: Pen, { trees = [], lit, end = 0 }: { trees?: readonly Post[]; lit?: Post; end?: 0 | 1 | 2 | "open" } = {}) => {
    const last = end === "open" ? { trees: [], poles: [] } : LAST[end];
    const across = (rgb: string, alpha: number) => {
      const ink = g.createLinearGradient(COURT_ENDS, 0, RIGHT, 0);
      for (const [share, much] of [[0, 0], [0.4, 0.7], [0.85, 1], [1, 0.5]] as const) ink.addColorStop(share, `rgba(${rgb},${alpha * much})`);
      return ink;
    };
    g.fillStyle = light ? across("176,176,184", 0.75) : across("98,110,138", 0.7);
    g.fillRect(COURT_ENDS, -2, RIGHT - COURT_ENDS, 3);
    g.fillStyle = light ? across("116,116,130", 0.7) : across("40,46,66", 0.7);
    for (let x = COURT_ENDS + JOINT; x < RIGHT; x += JOINT) g.fillRect(x, -1.8, 0.6, 2.8);
    const stand = (posts: readonly Post[], post: (x: number) => void) => {
      for (const [x, size, side = 1] of posts) {
        g.globalAlpha = 0.24 + 0.76 * size;
        at(g, x, 0, 0, size, () => {
          g.scale(side, 1);
          post(x);
        });
      }
      g.globalAlpha = 1;
    };
    stand([...last.trees, ...trees], (x) => plumTree(g, Math.abs(Math.round(x)) + 3));
    stand(last.poles, () => lanternPole(g));
    if (lit) {
      const [x, size, side = 1] = lit;
      if (!light) haze(g, x + 8 * side * size, -1, 38 * size, 4, 0, `rgb(${lamp})`, 0.34 * size);
      stand([lit], () => lanternPole(g, true));
    }
    for (const [x, size] of last.trees) petals(g, x + 12, 70 * size, Math.round(8 * size));
  };
  return { ...inks, burns, shed, glass, wood, gilt, dark, dye, pick, court, silk, petals, redPaper, flower };
}
