import { TAU, glow, type Look, type Pen, type Rgb } from "../look";
import { realmInks } from "./inks";

type P = readonly [number, number];

/** Part of a circle, as points. */
const bend = (x: number, y: number, r: number, from: number, to: number): P[] => Array.from({ length: 13 }, (_, i) => [x + Math.cos(from + ((to - from) * i) / 12) * r, y + Math.sin(from + ((to - from) * i) / 12) * r]);
/** Letters of our own, each in a box one unit high round 0, 0. They are round on purpose: old northern runes mean things to some people that do not belong here. */
const LETTERS: P[][][] = [
  [bend(0, 0, 0.4, 0, TAU), bend(0, 0, 0.09, 0, TAU)],
  [bend(0.1, 0, 0.42, 0.9, TAU - 0.9), bend(0.14, 0, 0.12, 0, TAU)],
  [bend(0, -0.24, 0.23, 0, TAU), bend(0, 0.24, 0.23, 0, Math.PI), [[0, -0.01], [0, 0.47]]],
  [bend(0, 0.1, 0.36, Math.PI, TAU), bend(0, 0.3, 0.36, Math.PI, TAU), bend(0, 0.36, 0.06, 0, TAU)],
  [[[0, -0.46], [0.36, 0.3], [-0.36, 0.3], [0, -0.46]], bend(0, 0.08, 0.07, 0, TAU)],
  [bend(0, 0.02, 0.42, -0.4, Math.PI + 0.4), bend(0, 0.02, 0.18, -0.4, Math.PI + 0.4), bend(0, -0.34, 0.06, 0, TAU)],
  [bend(-0.18, 0, 0.36, -1.1, 1.1), bend(0.18, 0, 0.36, Math.PI - 1.1, Math.PI + 1.1)],
  [bend(0, -0.2, 0.26, Math.PI * 0.9, TAU + 1.4), bend(0, 0.24, 0.18, -Math.PI / 2, Math.PI * 0.8)],
];

/** What everything in this world is drawn with, and its letters. */
export function runes(look: Look) {
  const { light, tone } = look;
  const ink = realmInks(look);
  const line = tone(light ? 0.72 : 0.64, ink.line);
  const wash = (colour: Rgb, k = 0.8) => tone(light ? k : k * 0.9, colour);
  const paint = (g: Pen, colour: string, width = 0.6) => {
    g.fillStyle = colour;
    g.fill();
    if (!width) return;
    g.strokeStyle = line;
    g.lineWidth = width;
    g.stroke();
  };
  const stroke = (g: Pen, points: readonly P[], width = 0.7, colour = line) => {
    g.strokeStyle = colour;
    g.lineWidth = width;
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.stroke();
  };
  const shape = (g: Pen, points: readonly P[], colour: string, width?: number) => {
    g.beginPath();
    points.forEach(([x, y]) => g.lineTo(x, y));
    g.closePath();
    paint(g, colour, width);
  };
  const at = (g: Pen, x: number, y: number, s: number, draw: () => void) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    draw();
    g.restore();
  };

  /** One letter; `on` from 0 to 1 is how brightly it burns. */
  const rune = (g: Pen, which: number, x: number, y: number, size: number, on: number, colour: Rgb = ink.rune) => {
    const letter = LETTERS[which % LETTERS.length];
    const draw = (stroke: string, width: number) => {
      g.strokeStyle = stroke;
      g.lineWidth = width;
      for (const part of letter) {
        g.beginPath();
        part.forEach(([u, v]) => g.lineTo(x + u * size, y + v * size));
        g.stroke();
      }
    };
    g.lineCap = g.lineJoin = "round";
    if (on > 0 && !light) glow(g, x, y, size * 1.7, colour, 0.42 * on);
    draw(tone(light ? 0.44 : 0.4, ink.rock), size * 0.12);
    if (on <= 0) return;
    g.globalAlpha = on;
    if (!light) draw(`rgba(${colour},.4)`, size * 0.36);
    draw(`rgb(${colour})`, size * (light ? 0.17 : 0.13));
    g.globalAlpha = 1;
  };

  /** A crystal growing out of 0, 0: `h` tall, leaning by `lean`. */
  const crystal = (g: Pen, x: number, y: number, h: number, w: number, lean: number, colour: Rgb, on = 0.5) => {
    g.save();
    g.translate(x, y);
    g.rotate(lean);
    if (!light) glow(g, 0, -h * 0.55, h * 1.15, colour, 0.12 + 0.34 * on);
    shape(g, [[-w * 0.62, 0], [-w, -h * 0.66], [-w * 0.1, -h], [w, -h * 0.72], [w * 0.62, 0]], wash(colour, 0.5 + on * 0.24), 0.55);
    g.fillStyle = light ? "rgba(255,255,255,.62)" : "rgba(255,255,255,.3)";
    g.beginPath();
    g.moveTo(-w * 0.62, 0);
    g.lineTo(-w, -h * 0.66);
    g.lineTo(-w * 0.1, -h);
    g.lineTo(-w * 0.16, -h * 0.6);
    g.lineTo(-w * 0.1, 0);
    g.fill();
    stroke(g, [[-w, -h * 0.66], [-w * 0.16, -h * 0.6], [w, -h * 0.72]], 0.4);
    stroke(g, [[-w * 0.16, -h * 0.6], [-w * 0.1, 0]], 0.4);
    g.restore();
  };

  /** A four-pointed spark. */
  const spark = (g: Pen, x: number, y: number, r: number, colour: Rgb, alpha = 1) => {
    g.globalAlpha = Math.max(0, alpha);
    if (!light) glow(g, x, y, r * 2.6, colour, 0.5);
    g.fillStyle = light ? `rgb(${colour})` : `rgb(${colour.map((v) => Math.round(v + (255 - v) * 0.5))})`;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const R = i % 2 ? r * 0.26 : r;
      g.lineTo(x + Math.cos((i / 8) * TAU) * R, y + Math.sin((i / 8) * TAU) * R);
    }
    g.fill();
    g.globalAlpha = 1;
  };

  return { ink, line, wash, paint, stroke, shape, at, rune, crystal, spark };
}
export type Runes = ReturnType<typeof runes>;
