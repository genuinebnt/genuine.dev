import type { Look, Rgb } from "../look";

export function realmInks({ light }: Look) {
  const pick = (day: Rgb, night: Rgb) => (light ? day : night);
  return {
    line: pick([58, 64, 92], [196, 206, 236]),
    sky: pick([122, 178, 208], [70, 96, 170]),
    rock: pick([128, 136, 164], [118, 128, 166]),
    grass: pick([116, 164, 112], [70, 116, 104]),
    leaf: pick([86, 146, 108], [84, 146, 122]),
    silver: pick([150, 186, 176], [138, 178, 186]),
    wood: pick([142, 112, 92], [134, 112, 108]),
    rune: pick([32, 152, 164], [116, 236, 226]),
    gold: pick([206, 150, 48], [246, 204, 116]),
    magic: pick([134, 96, 206], [186, 150, 255]),
    ember: pick([214, 104, 58], [255, 156, 92]),
    rose: pick([200, 92, 122], [236, 136, 160]),
    orc: pick([116, 150, 92], [128, 166, 108]),
    skin: pick([240, 206, 178], [206, 170, 146]),
    water: pick([126, 184, 212], [96, 146, 196]),
    lamp: [255, 214, 146],
  } satisfies Record<string, Rgb>;
}
export type RealmInks = ReturnType<typeof realmInks>;
