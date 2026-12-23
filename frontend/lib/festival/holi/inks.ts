import type { Look, Rgb } from "../look";

export type Powder = "rose" | "yellow" | "teal" | "green" | "violet" | "orange" | "blue";
export const POWDERS: readonly Powder[] = ["rose", "yellow", "teal", "orange", "violet", "green", "blue"];

type Ink = Powder | "wall" | "stone" | "shade" | "water" | "bark" | "brass" | "clay" | "lamp" | "leaf" | "skin";
export function holiInks({ light }: Look): Record<Ink, Rgb> {
  return light
    ? { rose: [226, 70, 128], yellow: [246, 188, 52], teal: [48, 168, 168], green: [122, 184, 86], violet: [142, 98, 196], orange: [240, 128, 54], blue: [86, 156, 220], wall: [236, 228, 216], stone: [196, 176, 154], shade: [120, 106, 112], water: [120, 164, 190], bark: [98, 82, 76], brass: [190, 142, 58], clay: [186, 104, 72], lamp: [255, 178, 96], leaf: [92, 140, 80], skin: [142, 96, 70] }
    : { rose: [238, 98, 148], yellow: [248, 200, 86], teal: [78, 190, 188], green: [140, 200, 108], violet: [166, 126, 216], orange: [246, 148, 78], blue: [112, 172, 232], wall: [196, 194, 212], stone: [168, 158, 164], shade: [112, 116, 144], water: [110, 146, 190], bark: [150, 134, 128], brass: [226, 180, 96], clay: [198, 122, 92], lamp: [255, 170, 88], leaf: [122, 172, 108], skin: [168, 122, 98] };
}
