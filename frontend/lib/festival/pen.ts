import type { Look, Pen } from "./look";

/** Small drawings written as paths, the way an SVG has them. */
export const line = (g: Pen, ink: string, width: number, path: string) => {
  g.strokeStyle = ink;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke(new Path2D(path));
};
/** One straight stroke between two points. */
export const stroke = (g: Pen, ink: string, width: number, x1: number, y1: number, x2: number, y2: number) => {
  g.strokeStyle = ink;
  g.lineWidth = width;
  g.beginPath();
  g.moveTo(x1, y1);
  g.lineTo(x2, y2);
  g.stroke();
};
export const fill = (g: Pen, ink: string | CanvasGradient, path: string) => {
  g.fillStyle = ink;
  g.fill(new Path2D(path));
};
/** Draws something around its own origin at a place on the page, turned and sized. */
export const at = (g: Pen, x: number, y: number, turn: number, size: number, draw: () => void) => {
  g.save();
  g.translate(x, y);
  g.rotate(turn);
  g.scale(size, size);
  draw();
  g.restore();
};
/** The same, upright. */
export const standAt = (g: Pen, x: number, y: number, size: number, draw: () => void) => at(g, x, y, 0, size, draw);
/** One ink for the light look and one for the dark. */
export const dayOrNight = ({ light }: Look) => (day: string, night: string) => (light ? day : night);
