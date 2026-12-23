import type { Look, Rgb } from "../look";

export function deepInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    line: pick([38, 72, 98], [176, 214, 236]),
    water: pick([70, 168, 196], [34, 104, 170]),
    abyss: pick([48, 122, 170], [16, 44, 104]),
    sand: pick([214, 190, 146], [120, 128, 160]),
    rock: pick([104, 134, 160], [84, 116, 158]),
    brass: pick([196, 142, 60], [232, 186, 104]),
    coral: pick([226, 104, 100], [255, 134, 128]),
    pink: pick([214, 112, 158], [246, 148, 196]),
    violet: pick([132, 108, 196], [176, 152, 250]),
    kelp: pick([72, 144, 112], [74, 164, 132]),
    glow: pick([22, 154, 160], [116, 244, 226]),
    lamp: [255, 222, 156],
  } satisfies Record<string, Rgb>;
}
