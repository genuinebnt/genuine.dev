import type { Pen, Rgb } from "./look";
import { mix, type Paints } from "./paint";

/** Snow in the pictures of every theme that has some. `shade` is the blue in its hollows. */
export function snowed({ light, c, shine, land, pens }: Paints, shade: Rgb) {
  const { draw, at } = pens;
  const white = light ? "#ffffff" : "rgb(196,208,230)";
  /** Snow on an edge that `d` goes along, `deep` thick, with the blue of its own shadow under it. */
  const snowOn = (g: Pen, d: string, deep: number) => {
    at(g, 0, 0.5, 1, () => draw(g, d, deep, light ? shine(shade, 0.95) : "rgb(112,132,172)"));
    draw(g, d, deep * 0.82, white);
  };
  /** Snowed-in ground: white where the light is, blue in its hollows. `top` is how high it is at x. */
  const snowfield = (g: Pen, from: number, to: number, top: (x: number) => number, foot: number, k = 1) => {
    const G = g.createLinearGradient(0, -Math.abs(foot) - 26, 0, foot);
    G.addColorStop(0, light ? `rgb(${mix(shade, [255, 255, 255], k)})` : c([176, 192, 224], 0, 0.3 + 0.46 * k));
    G.addColorStop(1, light ? `rgb(${mix(shade, [255, 255, 255], k * 0.6)})` : c([120, 140, 184], 0, 0.22 + 0.3 * k));
    land(g, from, to, top, foot, G);
  };
  return { white, snowOn, snowfield };
}
