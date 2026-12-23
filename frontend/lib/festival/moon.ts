import { TAU, type Pen } from "./look";

/** The moon at a phase: 0 is new, 1 full and 2 new again. */
export const phase = (g: Pen, x: number, y: number, R: number, p: number, lit: string, dark: string) => {
  g.fillStyle = dark;
  g.beginPath();
  g.arc(x, y, R, 0, TAU);
  g.fill();
  const f = p <= 1 ? p : 2 - p,
    s = p <= 1 ? 1 : -1,
    w = R * (1 - 2 * f);
  g.fillStyle = lit;
  g.beginPath();
  g.arc(x, y, R, -Math.PI / 2, Math.PI / 2, s < 0);
  g.ellipse(x, y, Math.abs(w), R, 0, Math.PI / 2, -Math.PI / 2, w > 0 === s > 0);
  g.fill();
};
