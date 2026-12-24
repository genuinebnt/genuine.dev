import { TAU, type Look, type Pen, type Rgb } from "../look";
import { warmInk } from "./inks";

export const RED: Rgb = [198, 58, 62];
const BALL_INKS: Rgb[] = [RED, [214, 160, 60], [92, 128, 178]];

/** What a tree is trimmed with, and what lies under it. */
export function trims(look: Look) {
  const { light, tone } = look;
  const warm = warmInk(look);

  const ball = (g: Pen, x: number, y: number, r: number, i: number) => {
    g.fillStyle = tone(light ? 0.94 : 0.86, BALL_INKS[i % 3]);
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.fillStyle = "rgba(255,255,255,.7)";
    g.beginPath();
    g.arc(x - r * 0.3, y - r * 0.35, r * 0.3, 0, TAU);
    g.fill();
  };
  const starOn = (g: Pen, x: number, y: number, R: number) => {
    g.fillStyle = light ? "#d99a26" : `rgb(${warm})`;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 ? R * 0.45 : R;
      g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    g.fill();
  };
  const parcel = (g: Pen, x: number, y: number, w: number, h: number, paper: Rgb, ribbon: Rgb) => {
    g.fillStyle = tone(light ? 0.72 : 0.62, paper);
    g.strokeStyle = tone(light ? 0.95 : 0.36, paper);
    g.lineWidth = 0.5;
    g.beginPath();
    g.roundRect(x, y - h, w, h, 0.8);
    g.fill();
    g.stroke();
    g.fillStyle = tone(light ? 0.9 : 0.84, ribbon);
    g.fillRect(x + w * 0.44, y - h, w * 0.14, h);
    g.fillRect(x, y - h * 0.58, w, h * 0.13);
    const knot = x + w * 0.51;
    g.beginPath();
    g.ellipse(knot - 1.9, y - h - 1, 2, 1.1, 0.5, 0, TAU);
    g.ellipse(knot + 1.9, y - h - 1, 2, 1.1, -0.5, 0, TAU);
    g.fill();
  };
  return { ball, starOn, parcel };
}
