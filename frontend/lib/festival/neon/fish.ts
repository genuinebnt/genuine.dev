import { TAU, type Look, type Pen } from "../look";
import type { Signs } from "./signs";

/** Where it swims: the middle of its way on the sheet, how far to each side, how far up and down, and its size there. */
const WAY = { x: 1031, y: 37, aside: 14, up: 3.4, size: 1.32 };
/** Strokes of its tail in one round. */
const STROKES = 8;

/** A long slim fish made of light, pink at its head and blue at its tail, with whiskers, fins like thin cloth and a forked tail. It swims to and fro in the light it is made of. */
export function fish({ light, tone }: Look, { ink }: Signs) {
  /** Its colour is only as thick as light is: the city and the rain are seen through it. */
  const colours = (g: Pen) => {
    const paint = g.createLinearGradient(28, 0, -44, 0);
    paint.addColorStop(0, `rgba(${ink.pink},${light ? 0.62 : 0.72})`);
    paint.addColorStop(0.5, `rgba(${ink.violet},${light ? 0.42 : 0.5})`);
    paint.addColorStop(1, `rgba(${ink.cyan},${light ? 0.42 : 0.46})`);
    return paint;
  };
  const edge = light ? `rgb(${ink.cyan.map((v) => Math.round(v * 0.78))})` : `rgba(${ink.cyan},.95)`;

  /** `u` goes from 0 to 1 over one round. */
  return (g: Pen, u: number) => {
    const round = u * TAU;
    const swim = round * STROKES;
    const spine = (s: number) => Math.sin(swim - s * 3.1) * (0.6 + s * s * 6.4);
    const thick = (s: number) => 8.4 * Math.sin(Math.PI * Math.min(1, s * 0.92 + 0.03)) ** 0.62 * (1 - s * 0.5);
    const at = (s: number, side: number) => [-(s - 0.42) * 62, spine(s) + side * thick(s)] as const;
    const body = () => {
      g.beginPath();
      for (let i = 0; i <= 20; i++) g.lineTo(...at(i / 20, -1));
      for (let i = 20; i >= 0; i--) g.lineTo(...at(i / 20, 1));
      g.closePath();
    };
    g.save();
    g.translate(WAY.x + Math.sin(round) * WAY.aside, WAY.y + Math.sin(round * 2) * WAY.up);
    g.rotate(Math.cos(round * 2) * 0.05 - 0.05);
    g.scale(WAY.size, WAY.size);

    g.strokeStyle = edge;
    g.lineWidth = 0.5;
    const tail = spine(1);
    const flick = Math.cos(swim - 3.1) * 5;
    for (const side of [-1, 1]) {
      g.fillStyle = `rgba(${side < 0 ? ink.cyan : ink.pink},.28)`;
      g.beginPath();
      g.moveTo(-34, tail);
      g.bezierCurveTo(-46, tail + side * 4, -52, tail + side * 16 + flick, -64, tail + side * 15 + flick);
      g.bezierCurveTo(-57, tail + side * 7 + flick, -50, tail + side * 2, -34, tail);
      g.fill();
      g.stroke();
      const [x, y] = at(0.36, side);
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x - 7, y + side * 9, x - 17, y + side * 9 + Math.sin(swim) * 2);
      g.quadraticCurveTo(x - 11, y + side * 3, x - 11, y - side);
      g.fill();
      g.stroke();
    }

    body();
    g.fillStyle = colours(g);
    g.fill();
    g.save();
    g.clip();
    g.strokeStyle = `rgba(255,255,255,${light ? 0.7 : 0.34})`;
    g.lineWidth = 0.45;
    for (let i = 5; i < 17; i++)
      for (let k = -2; k <= 2; k++) {
        g.beginPath();
        g.arc(at(i / 20, 0)[0], spine(i / 20) + k * 3.4 + (i % 2) * 1.7, 2.1, -1.2, 1.2);
        g.stroke();
      }
    g.restore();
    body();
    g.strokeStyle = edge;
    g.lineWidth = 0.7;
    g.stroke();

    g.fillStyle = light ? tone(0.9, ink.line) : "#fff";
    g.beginPath();
    g.arc(20.4, spine(0.08) - 2, 1.1, 0, TAU);
    g.fill();
    g.lineWidth = 0.5;
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(26, spine(0) + side);
      g.quadraticCurveTo(31, spine(0) + side * 3, 33, spine(0) + side * 6);
      g.stroke();
    }
    g.restore();
  };
}
