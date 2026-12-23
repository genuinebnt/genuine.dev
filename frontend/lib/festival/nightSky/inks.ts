import type { Look } from "../look";

export function nightInks({ light }: Look) {
  return {
    blue: light ? [72, 104, 168] : [164, 192, 240],
    violet: light ? [122, 100, 176] : [170, 150, 226],
    gold: light ? [186, 138, 52] : [246, 212, 140],
    lamp: [255, 206, 136],
    moonlight: [244, 236, 214],
    coat: light ? [186, 84, 72] : [222, 124, 108],
  };
}
