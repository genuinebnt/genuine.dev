import type { Look, Rgb } from "../look";

/** A map-maker's inks. The line is brown on a light page and the colour of old paper on a dark one. */
export function questInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    line: pick([84, 62, 44], [226, 208, 176]),
    paper: pick([232, 214, 178], [116, 100, 78]),
    sea: pick([120, 162, 184], [92, 132, 160]),
    leaf: pick([104, 144, 96], [112, 152, 108]),
    pine: pick([70, 116, 92], [84, 134, 112]),
    roof: pick([190, 88, 66], [196, 104, 80]),
    slate: pick([92, 112, 146], [120, 144, 184]),
    stone: pick([196, 186, 170], [148, 142, 134]),
    rock: pick([168, 156, 144], [132, 126, 124]),
    wood: pick([158, 114, 74], [168, 126, 88]),
    gold: pick([204, 152, 56], [236, 194, 106]),
    trail: pick([186, 66, 52], [228, 122, 94]),
    scale: pick([84, 142, 116], [104, 168, 138]),
    lamp: [255, 208, 138],
  } satisfies Record<string, Rgb>;
}
export type QuestInks = ReturnType<typeof questInks>;
