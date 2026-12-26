import type { MakeOwnPage } from "../../costume";
import { TAU, haze, smooth, type Pen, type Rgb } from "../../look";
import { at, fill, line } from "../../pen";
import { blinks, eyes } from "../../small";
import { birchWood } from "./birchWood";

/** The four in their order: where each stands, how large it is, how far it tips, and the colour of its scarf by day and by night. The first one is the duck. They only wobble; the last one, with some room before it, sits down. */
const LINE: readonly { x: number; size: number; tips: number; day: Rgb; night: Rgb }[] = [
  { x: 54, size: 0.92, tips: 0.07, day: [196, 78, 88], night: [214, 112, 118] },
  { x: 108, size: 0.86, tips: 0.11, day: [74, 134, 197], night: [122, 164, 214] },
  { x: 143, size: 0.8, tips: 0.16, day: [84, 154, 128], night: [122, 184, 160] },
  { x: 179, size: 0.78, tips: 0.62, day: [214, 122, 70], night: [214, 140, 96] },
];
/** Every so many seconds they get to where it is slippery, and one slips so much later than the one before. Whoever opens the page finds the last one sitting. */
const [EVERY, NEXT, FROM] = [15, 1.7, 8];
/** So long the last one sits. */
const SITS = 5.2;

/** Series: a duck with the light in its beak and three ducklings, one behind the other. Where it is slippery they all wobble a little, and the last one sits down. */
export const slipperyWay: MakeOwnPage = (look) => {
  const { light, tone } = look;
  const { wood, lantern, warm, ice, pick } = birchWood(look);
  const orange = pick("#e8964a", "#cf8a4c");
  const [brown, wing, cheek] = [pick("#a98566", "#8d725c"), pick("#8a6a50", "#6f5a4a"), pick("#d8bd9f", "#b59d87")];
  const [yellow, fluff] = [pick("#f0cb62", "#d3b25c"), pick("#dcb047", "#b7974c")];
  const ink = pick("#221d20", "#110e12");

  /** `tips` is how far it is tipped itself: the lantern in its beak hangs down all the same. */
  const duck = (g: Pen, scarf: string, open: number, flaps: number, tips: number) => {
    line(g, orange, 2.2, "M-1 -8 V0 H-6 M8 -8 V0 H3");
    fill(g, brown, "M-13 -20 C-14 -8 -2 -4.6 9 -5 C22 -6 30 -14 35 -28 C28 -24 20 -25 13 -27 C2 -30 -12 -30 -13 -20 Z");
    at(g, 0, -22, -0.5 * flaps, 1, () => fill(g, wing, "M0 0 C8 -4.6 20 -1 25 7 C14 13 2 11 0 0 Z"));
    line(g, brown, 10, "M-6.6 -20 C-9 -26 -10 -32 -9.6 -38");
    fill(g, brown, "M-19 -42 a9 8.8 0 1 0 18 0 a9 8.8 0 1 0 -18 0");
    fill(g, cheek, "M-18 -39 a5.4 4.6 0 1 0 10.8 0 a5.4 4.6 0 1 0 -10.8 0");
    fill(g, orange, "M-16.6 -43 C-21 -43.4 -26 -41 -27.6 -38.4 C-25 -36.4 -20 -36 -16 -37.4 Z");
    eyes(g, [[-12, -44.4]], 1.7, open, ink);
    line(g, scarf, 5, "M-13.4 -28 Q-8 -25.4 -3.4 -28.6");
    line(g, scarf, 4.2, "M-2.6 -28.6 Q3 -33 9 -31");
    at(g, -24.6, -38.6, -1.5 * tips, 1, () => {
      g.translate(0, 14.6);
      lantern(g, false);
    });
  };
  const duckling = (g: Pen, scarf: string, open: number, flaps: number) => {
    line(g, orange, 1.9, "M-1 -5 V0 H-5 M5 -5 V0 H1");
    fill(g, yellow, "M-9 -12 C-10 -5 -3 -2.6 4 -3 C11 -3.6 15 -8 16.6 -16 C12 -13 8 -14 3 -16 C-3 -18 -8 -18 -9 -12 Z");
    at(g, 1, -12.6, -0.9 * flaps, 1, () => fill(g, fluff, "M0 0 C4 -2.6 9 -1 11 3 C6 6 1 5.4 0 0 Z"));
    fill(g, yellow, "M-15 -23 a8.6 8.4 0 1 0 17.2 0 a8.6 8.4 0 1 0 -17.2 0");
    line(g, fluff, 1.3, "M-6.4 -31 Q-6 -34 -3.4 -34.4 M-5 -31 Q-3.4 -33 -1 -32.4");
    fill(g, orange, "M-13.4 -24 C-16.4 -24.4 -19.6 -23 -20.6 -21 C-18.6 -19.4 -15.6 -19.2 -12.8 -20.2 Z");
    eyes(g, [[-9, -24.6]], 1.6, open, ink);
    line(g, scarf, 3.6, "M-11.4 -14.6 Q-6 -12 -.6 -15");
    line(g, scarf, 3.2, "M0 -15 Q4 -19 8.4 -18");
  };

  return {
    beside: {
      view: (g) => {
        wood(g, [[-92, 60, 0.7], [-74, 88, 0.9]], 0);
        fill(g, light ? tone(0.36, ice) : tone(0.42, ice), "M4 1 C8 -2.6 30 -4.4 70 -4.6 C130 -5 212 -4.6 226 1 Z");
        line(g, pick("#ffffff", "rgba(214,228,250,.5)"), 0.8, "M74 -2.6 H94 M101 -2.6 H105 M158 -2 H170 M16 -1.4 H32");
        if (!light) haze(g, 28, -1, 46, 4, 0, `rgb(${warm})`, 0.36);
      },
      moves: (g, t) => LINE.forEach(({ x, size, tips: far, day, night }, i) => {
        // How long ago this one began to slip.
        const since = (t + FROM - i * NEXT + EVERY) % EVERY;
        const isLast = i === LINE.length - 1;
        const slips = isLast ? smooth(since / 0.5) * (1 - smooth((since - SITS) / 1.1)) : smooth(since / 0.35) * Math.exp(-Math.max(0, since - 0.35) * 1.1) * Math.cos(Math.max(0, since - 0.35) * 5);
        const flaps = Math.abs(slips) * (0.6 + 0.4 * Math.sin(since * 14)) * (1 - smooth((since - 2) / 0.8));
        const breath = Math.sin((t / 60) * TAU * 20 - i);
        const scarf = tone(light ? 0.9 : 0.8, light ? day : night);
        const open = blinks(t, 4 + i * 2.3);
        const tips = far * slips;
        at(g, x - 3 * slips * (i + 1) / LINE.length, -2 + (isLast ? 3.4 * slips : 0), tips, size, () => {
          g.scale(1 - breath * 0.008, 1 + breath * 0.014);
          (i ? duckling : duck)(g, scarf, open, flaps, tips);
        });
      }),
    },
  };
};
