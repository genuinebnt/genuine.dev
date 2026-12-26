import type { Look, Rgb } from "./look";

/** The people of the quiet pictures do not all look alike: four skins, each with what is a little redder on it, its shade, and what is darkest in every face. */
export function skins({ light, tone }: Look) {
  const ink = (colour: Rgb) => tone(light ? 0.96 : 0.86, colour);
  const one = (skin: Rgb, blush: Rgb, shade: Rgb) => ({ skin: ink(skin), blush: ink(blush), shade: ink(shade) });
  return {
    fair: one([247, 210, 184], [240, 166, 146], [226, 178, 150]),
    tan: one([228, 176, 136], [214, 132, 104], [200, 146, 108]),
    brown: one([176, 120, 84], [180, 104, 78], [148, 98, 68]),
    dark: one([134, 88, 64], [148, 84, 64], [108, 70, 52]),
    eye: "#231a22",
  };
}
