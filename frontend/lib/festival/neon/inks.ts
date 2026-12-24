import { ownOf } from "../../themeOptions";
import type { Look, Rgb } from "../look";

export function neonInks(look: Look) {
  const { light } = look;
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    /** The buildings: a cool violet grey. */
    wall: pick([86, 88, 132], [142, 138, 200]),
    line: pick([54, 52, 92], [196, 192, 240]),
    haze: pick([196, 150, 190], [150, 70, 160]),
    ...{
      pink_and_blue: {
        pink: pick([214, 62, 134], [255, 92, 170]),
        cyan: pick([24, 150, 176], [84, 220, 238]),
        amber: pick([214, 128, 36], [255, 190, 96]),
        lime: pick([88, 158, 70], [170, 236, 120]),
        violet: pick([124, 88, 206], [176, 140, 255]),
      },
      amber: {
        pink: pick([206, 84, 30], [255, 134, 66]),
        cyan: pick([202, 146, 22], [255, 214, 120]),
        amber: pick([214, 118, 28], [255, 180, 80]),
        lime: pick([176, 142, 34], [246, 224, 142]),
        violet: pick([178, 88, 52], [246, 156, 104]),
      },
      green: {
        pink: pick([34, 146, 92], [84, 240, 156]),
        cyan: pick([22, 146, 128], [96, 232, 206]),
        amber: pick([128, 150, 34], [206, 240, 110]),
        lime: pick([82, 154, 50], [160, 242, 104]),
        violet: pick([58, 132, 110], [130, 214, 180]),
      },
    }[ownOf("neon", look).signs],
    lamp: [255, 212, 150],
  } satisfies Record<string, Rgb>;
}
export type NeonInks = ReturnType<typeof neonInks>;
