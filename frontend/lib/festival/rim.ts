import type { Box, Pen, Rgb } from "./look";

/** A warm edge on a card near something lit: strongest at `cx` along its top and gone `R` away from there. */
export function rimLight(g: Pen, box: Box, cx: number, R: number, strength: number, ink: Rgb) {
  if (cx < -R || cx > box.w + R) return;
  const G = g.createRadialGradient(cx, box.y, 0, cx, box.y, R);
  G.addColorStop(0, `rgba(${ink},${strength})`);
  G.addColorStop(1, `rgba(${ink},0)`);
  g.strokeStyle = G;
  g.lineWidth = 1.2;
  g.beginPath();
  g.roundRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1, box.r);
  g.stroke();
  g.save();
  g.clip();
  g.fillStyle = G;
  g.globalAlpha = 0.16;
  g.fillRect(box.x, box.y, box.w, R * 0.6);
  g.restore();
}
