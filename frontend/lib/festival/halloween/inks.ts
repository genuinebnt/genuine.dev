import type { Look, Rgb } from "../look";

export function halloweenInks({ light, tone }: Look) {
  /** Leaves that have come down: orange, amber, rust and olive. */
  const fallen: Rgb[] = [
    [196, 112, 52],
    [206, 146, 70],
    [168, 84, 52],
    [150, 128, 76],
  ];
  const inTheDark = (ink: Rgb) => tone(light ? 0.9 : 0.88, ink);
  return {
    fallen,
    /** What burns inside a pumpkin. */
    lamp: light ? [190, 92, 20] : [244, 166, 92],
    moonlight: light ? [232, 206, 150] : [238, 226, 196],
    vine: light ? [112, 124, 74] : [122, 136, 86],
    /** From the shaded side to the lit one. */
    skin: (light
      ? [
          [190, 104, 52],
          [218, 136, 76],
          [236, 166, 108],
          [247, 200, 152],
        ]
      : [
          [92, 44, 24],
          [140, 72, 36],
          [182, 102, 54],
          [216, 142, 88],
        ]
    ).map(inTheDark),
    stem: (light
      ? [
          [92, 104, 62],
          [128, 140, 88],
          [166, 174, 122],
        ]
      : [
          [58, 68, 42],
          [92, 104, 64],
          [134, 144, 96],
        ]
    ).map(inTheDark),
  };
}
