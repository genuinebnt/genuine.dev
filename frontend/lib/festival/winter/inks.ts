import type { Look } from "../look";

export function winterInks({ light, tone }: Look) {
  const ice = light ? [92, 140, 192] : [176, 206, 240];
  const snow = light ? [255, 255, 255] : [196, 214, 246];
  return {
    ice,
    snow,
    scarf: light ? [190, 74, 82] : [214, 104, 112],
    wood: light ? [70, 92, 130] : [140, 164, 206],
    frostInk: tone(0.62, ice),
    aurora: [110, 226, 176],
  };
}
