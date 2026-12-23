import type { Look, Rgb } from "../look";

/** The paints on the eggs: pink, blue, yellow, green, lilac, cream and orange. */
export type Ink = "p" | "b" | "y" | "g" | "l" | "c" | "o";

export function easterInks({ light }: Look) {
  const paints: Record<Ink, Rgb> = light
    ? {
        p: [224, 132, 160],
        b: [104, 158, 208],
        y: [236, 190, 84],
        g: [122, 176, 120],
        l: [158, 136, 204],
        c: [250, 244, 234],
        o: [232, 138, 92],
      }
    : {
        p: [232, 142, 170],
        b: [120, 170, 222],
        y: [240, 200, 104],
        g: [132, 190, 130],
        l: [170, 148, 220],
        c: [240, 232, 220],
        o: [240, 150, 104],
      };
  return {
    paints,
    grass: light ? [104, 150, 84] : [116, 158, 96],
    caneRed: [218, 62, 70],
    caneGreen: light ? [92, 160, 112] : [120, 186, 136],
  };
}
