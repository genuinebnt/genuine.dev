import type { Look, Rgb } from "../look";

export function lunarInks({ light }: Look): Record<"red" | "deep" | "gold" | "plum" | "pale" | "bark" | "lamp" | "wall" | "tile" | "stone" | "water" | "leaf" | "jade", Rgb> {
  return light
    ? { red: [204, 58, 48], deep: [148, 34, 34], gold: [184, 130, 44], plum: [214, 74, 104], pale: [248, 196, 206], bark: [84, 66, 64], lamp: [255, 190, 116], wall: [226, 222, 216], tile: [72, 80, 98], stone: [150, 154, 164], water: [124, 162, 196], leaf: [86, 132, 84], jade: [58, 122, 128] }
    : { red: [226, 76, 60], deep: [150, 44, 42], gold: [230, 184, 104], plum: [228, 96, 122], pale: [246, 190, 204], bark: [150, 126, 122], lamp: [255, 178, 104], wall: [196, 204, 222], tile: [130, 146, 180], stone: [150, 164, 190], water: [116, 146, 190], leaf: [116, 168, 116], jade: [78, 160, 162] };
}
