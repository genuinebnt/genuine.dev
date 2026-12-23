import type { Look, Rgb } from "../look";

type Ink = "frond" | "sun" | "trunk" | "roof" | "wall" | "wood" | "water" | "earth" | "brass" | "hull" | "lamp" | "yellow" | "orange" | "red" | "white" | "violet" | "leaf" | "gold" | "skin";

export function onamInks({ light }: Look): Record<Ink, Rgb> {
  return light
    ? { frond: [66, 112, 74], sun: [138, 172, 92], trunk: [132, 114, 98], roof: [184, 98, 68], wall: [240, 228, 208], wood: [108, 68, 50], water: [104, 158, 176], earth: [198, 162, 128], brass: [190, 140, 54], hull: [70, 48, 42], lamp: [255, 190, 104], yellow: [246, 192, 50], orange: [236, 130, 42], red: [208, 54, 50], white: [255, 253, 246], violet: [166, 56, 124], leaf: [92, 148, 74], gold: [190, 144, 56], skin: [122, 80, 58] }
    : { frond: [104, 160, 122], sun: [150, 190, 118], trunk: [164, 150, 138], roof: [204, 122, 92], wall: [206, 200, 198], wood: [170, 122, 98], water: [104, 156, 184], earth: [184, 152, 128], brass: [226, 178, 92], hull: [168, 126, 106], lamp: [255, 184, 100], yellow: [246, 196, 76], orange: [238, 142, 66], red: [222, 82, 74], white: [244, 240, 228], violet: [190, 88, 150], leaf: [122, 176, 104], gold: [226, 182, 100], skin: [176, 126, 100] };
}
