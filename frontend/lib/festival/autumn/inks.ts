import type { Look, Rgb } from "../look";

export function autumnInks({ light }: Look) {
  /** Rust, amber, dark red, straw and brown. */
  const leaves: Rgb[] = [
    [196, 84, 44],
    [214, 136, 56],
    [176, 62, 48],
    [206, 168, 82],
    [150, 98, 54],
  ];
  return {
    leaves,
    bark: light ? [120, 84, 58] : [160, 122, 92],
    moss: light ? [126, 128, 78] : [150, 152, 100],
    lamp: [252, 204, 126],
    berry: [190, 52, 48],
    acornCup: [112, 78, 52],
  };
}
