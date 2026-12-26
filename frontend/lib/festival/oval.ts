import { TAU, type Pen } from "./look";

/** Something round, or a part of a face. */
export function oval(g: Pen, ink: string | CanvasGradient, x: number, y: number, rx: number, ry = rx, turn = 0) {
  g.fillStyle = ink;
  g.beginPath();
  g.ellipse(x, y, rx, ry, turn, 0, TAU);
  g.fill();
}
