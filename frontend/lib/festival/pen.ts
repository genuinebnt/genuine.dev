import type { Look, Pen } from "./look";

/** Small drawings written as paths, the way an SVG has them. */
export const line = (g: Pen, ink: string, width: number, path: string) => {
  g.strokeStyle = ink;
  g.lineWidth = width;
  g.lineCap = "round";
  g.lineJoin = "round";
  g.stroke(new Path2D(path));
};
export const fill = (g: Pen, ink: string, path: string) => {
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
/** Something that hangs from the top edge on a thread and swings. */
export const onThread = (g: Pen, ink: string, x: number, length: number, swing: number, draw: () => void) =>
  at(g, x, 0, swing, 1, () => {
    g.strokeStyle = ink;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, length);
    g.stroke();
    draw();
  });
/** One ink for the light look and one for the dark. */
export const dayOrNight = ({ light }: Look) => (day: string, night: string) => (light ? day : night);
