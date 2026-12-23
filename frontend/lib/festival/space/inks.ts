import type { Look, Rgb } from "../look";

export function spaceInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    hull: pick([92, 108, 140], [150, 168, 206]),
    line: pick([52, 66, 100], [190, 206, 236]),
    teal: pick([44, 150, 158], [104, 214, 212]),
    amber: pick([214, 140, 50], [250, 196, 112]),
    coral: pick([214, 98, 88], [240, 136, 120]),
    violet: pick([128, 108, 190], [172, 152, 236]),
    blue: pick([78, 130, 200], [122, 174, 240]),
    sand: pick([214, 172, 118], [224, 184, 132]),
    mint: pick([110, 176, 142], [136, 208, 172]),
    ice: pick([168, 200, 222], [196, 222, 240]),
    leaf: pick([88, 150, 96], [116, 184, 124]),
    lamp: [255, 214, 150],
  } satisfies Record<string, Rgb>;
}
export type SpaceInks = ReturnType<typeof spaceInks>;
