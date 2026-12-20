/**
 * Progress in the tab icon (M268): a ring that fills as the reader moves through a post, so a background tab
 * shows where they were even when its title is cut. Drawn on a canvas and handed to the page as the icon.
 */

const SIZE = 32;
const STROKE = 5;

/** The arc's start (12 o'clock) and end in radians for a percentage; a ring past 99% is closed. */
export function ringAngles(percent: number): { from: number; to: number } {
  const clamped = Math.min(100, Math.max(0, percent));
  const from = -Math.PI / 2;
  return { from, to: from + (clamped / 100) * Math.PI * 2 };
}

/** Draws the ring and returns it as a PNG data URL, or null where a canvas is not available. */
export function ringIcon(percent: number, colours: { track: string; fill: string }): string | null {
  const canvas = document.createElement("canvas");
  canvas.width = SIZE;
  canvas.height = SIZE;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  const radius = (SIZE - STROKE) / 2;
  ctx.lineWidth = STROKE;
  ctx.strokeStyle = colours.track;
  ctx.beginPath();
  ctx.arc(SIZE / 2, SIZE / 2, radius, 0, Math.PI * 2);
  ctx.stroke();
  const { from, to } = ringAngles(percent);
  if (to > from) {
    ctx.strokeStyle = colours.fill;
    ctx.lineCap = percent >= 100 ? "butt" : "round";
    ctx.beginPath();
    ctx.arc(SIZE / 2, SIZE / 2, radius, from, to);
    ctx.stroke();
  }
  return canvas.toDataURL("image/png");
}
