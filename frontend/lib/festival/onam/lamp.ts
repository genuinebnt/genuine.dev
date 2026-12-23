import { glow, type Look, type Pen } from "../look";
import { fill, line } from "../pen";
import { onamInks } from "./inks";

/** The brass oil lamp that stands in a house's doorway: a foot, a turned stem, a dish with its wicks, and a plain pointed top. */
export function lamps(look: Look) {
  const { light, tone } = look;
  const { brass, lamp } = onamInks(look);
  const bright = tone(light ? 0.94 : 0.88, light ? [222, 176, 84] : [244, 204, 124]);
  const mid = tone(light ? 0.92 : 0.72, brass);
  const deep = tone(light ? 0.96 : 0.46, light ? [138, 94, 32] : brass);

  /** One flame, its wick at x, y, `h` high. */
  const flame = (g: Pen, x: number, y: number, h: number, sway = 0) => {
    const F = g.createLinearGradient(0, y - h, 0, y);
    F.addColorStop(0, light ? "rgb(244,136,44)" : "rgb(255,176,84)");
    F.addColorStop(0.6, "rgb(255,212,110)");
    F.addColorStop(1, "rgb(255,244,206)");
    g.fillStyle = F;
    g.beginPath();
    g.moveTo(x + sway * h, y - h);
    g.bezierCurveTo(x + h * 0.36, y - h * 0.46, x + h * 0.26, y, x, y);
    g.bezierCurveTo(x - h * 0.26, y, x - h * 0.36, y - h * 0.46, x + sway * h, y - h);
    g.fill();
  };
  /** The lamp, 50 high with its foot at 0. `flicker` moves its flames. */
  const standing = (g: Pen, flicker = 0, lit = true) => {
    const G = g.createLinearGradient(-10, 0, 10, 0);
    G.addColorStop(0, deep);
    G.addColorStop(0.35, bright);
    G.addColorStop(0.6, mid);
    G.addColorStop(1, deep);
    if (!light && lit) glow(g, 0, -36, 62, lamp, 0.3);
    g.fillStyle = G;
    g.fill(new Path2D("M-10 0 C-10 -2.6 -7 -3.4 -4.4 -4 C-3 -4.6 -2.4 -5.6 -2.2 -7 C-3.4 -7.6 -3.4 -9 -2.2 -9.6 L-1.5 -16 C-2.8 -16.8 -2.8 -18.6 -1.5 -19.4 L-1.4 -26 C-2.8 -27 -2.6 -28.8 -1.6 -29.4 C-3 -30.4 -9.6 -31.6 -11.4 -34.6 L11.4 -34.6 C9.6 -31.6 3 -30.4 1.6 -29.4 C2.6 -28.8 2.8 -27 1.4 -26 L1.5 -19.4 C2.8 -18.6 2.8 -16.8 1.5 -16 L2.2 -9.6 C3.4 -9 3.4 -7.6 2.2 -7 C2.4 -5.6 3 -4.6 4.4 -4 C7 -3.4 10 -2.6 10 0 Z"));
    g.fill(new Path2D("M-1.2 -34.6 L-1.4 -38 C-2.8 -39 -2.6 -41 -1.2 -41.8 C-1.8 -43.4 -1 -45.6 0 -49.6 C1 -45.6 1.8 -43.4 1.2 -41.8 C2.6 -41 2.8 -39 1.4 -38 L1.2 -34.6 Z"));
    line(g, deep, 0.5, "M-10 -34.4 H10 M-7.6 -2.6 H7.6 M-2.2 -8.4 H2.2 M-1.8 -17.8 H1.8 M-1.8 -28.4 H1.8");
    if (!lit) return;
    for (const [i, x] of [-11, -5.4, 5.4, 11].entries()) flame(g, x, -34.2, 5.8 + Math.sin(flicker + i * 1.9) * 0.5, Math.sin(flicker * 1.5 + i) * 0.06);
  };
  /** A woven basket heaped with the morning's flowers, 30 wide with its foot at 0. */
  const basket = (g: Pen, heap: (g: Pen) => void) => {
    heap(g);
    const cane = tone(light ? 0.8 : 0.56, light ? [196, 156, 96] : [206, 170, 116]);
    const under = tone(light ? 0.96 : 0.34, light ? [138, 98, 54] : [186, 146, 96]);
    fill(g, cane, "M-14 -12 H14 L10.4 0 H-10.4 Z");
    let weave = "";
    for (let r = 0; r < 4; r++) for (let i = -6; i < 6; i++) if ((i + r) % 2) weave += `M${i * 2.2 * (1 - r * 0.06)} ${-10.4 + r * 2.8} h2.2 `;
    line(g, under, 0.8, weave);
    line(g, under, 1, "M-14.4 -12 H14.4 M-10.4 -.4 H10.4");
  };
  return { standing, flame, basket, bright, mid, deep };
}
