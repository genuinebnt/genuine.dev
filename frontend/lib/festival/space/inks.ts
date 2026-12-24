import { ownOf } from "../../themeOptions";
import type { Look, Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";

export function spaceInks(look: Look) {
  const { light } = look;
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  /** The last five are the light of the instruments: a warning or a marking, a line on a screen, a level, and by day in the evening the light behind a glass and the glass in it. */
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
    ...{
      amber: { warn: pick([214, 140, 50], [250, 196, 112]), trace: pick([44, 150, 158], [104, 214, 212]), level: pick([78, 130, 200], [122, 174, 240]), behind: EVENING_LAMP, glass: [255, 240, 204] },
      green: { warn: pick([116, 158, 40], [206, 240, 120]), trace: pick([46, 146, 84], [104, 228, 148]), level: pick([70, 154, 104], [120, 214, 156]), behind: [116, 206, 140], glass: [214, 244, 204] },
      blue: { warn: pick([64, 148, 214], [150, 220, 255]), trace: pick([52, 104, 206], [112, 168, 255]), level: pick([84, 124, 214], [140, 180, 255]), behind: [116, 172, 240], glass: [208, 230, 255] },
    }[ownOf("space", look).instruments],
  } satisfies Record<string, Rgb>;
}
export type SpaceInks = ReturnType<typeof spaceInks>;
