import type { Look, Rgb } from "../look";

export function neonInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    /** The buildings: a cool violet grey. */
    wall: pick([86, 88, 132], [142, 138, 200]),
    line: pick([54, 52, 92], [196, 192, 240]),
    haze: pick([196, 150, 190], [150, 70, 160]),
    pink: pick([214, 62, 134], [255, 92, 170]),
    cyan: pick([24, 150, 176], [84, 220, 238]),
    amber: pick([214, 128, 36], [255, 190, 96]),
    lime: pick([88, 158, 70], [170, 236, 120]),
    violet: pick([124, 88, 206], [176, 140, 255]),
    lamp: [255, 212, 150],
  } satisfies Record<string, Rgb>;
}
export type NeonInks = ReturnType<typeof neonInks>;
