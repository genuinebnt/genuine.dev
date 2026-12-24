import { around, type Drawing, type Part } from "../costume";
import { pineInk } from "../firs";
import { TAU, glow, seeded, type Look, type Pen, type Rand, type Rgb } from "../look";
import { besideParts } from "../onTools";
import { warmInk } from "./inks";
import type { holly } from "./holly";
import { trims } from "./trims";

const BULBS: readonly Rgb[] = [
  [232, 84, 78],
  [250, 196, 92],
  [96, 184, 132],
  [104, 160, 226],
];
export type Bulb = { x: number; y: number };

/** Small coloured bulbs, each brighter and fainter in its own time. `q` goes round once in the festival's loop. */
export const lightString = ({ light }: Look) => (g: Pen, bulbs: readonly Bulb[], q: number) =>
  bulbs.forEach(({ x, y }, i) => {
    const lit = 0.55 + 0.45 * Math.sin(q * 2 + i * 1.7);
    const ink = BULBS[i % BULBS.length];
    if (!light) glow(g, x, y, 5.5, ink, 0.42 * lit);
    g.fillStyle = light ? `rgb(${ink.map((v) => Math.floor(v * 0.84))})` : `rgba(${ink},${0.7 + 0.3 * lit})`;
    g.beginPath();
    g.arc(x, y, 1.35, 0, TAU);
    g.fill();
    g.fillStyle = `rgba(255,255,255,${0.75 * lit})`;
    g.beginPath();
    g.arc(x - 0.3, y - 0.4, 0.5, 0, TAU);
    g.fill();
  });

/** Fir, and what is bound from it: garlands along a section's line and down the left of a series' parts. */
export function garlands(look: Look, { berry, sprig }: Pick<ReturnType<typeof holly>, "berry" | "sprig">) {
  const { light, tone } = look;
  const pine = pineInk(look);
  const warm = warmInk(look);
  const twig: Rgb = light ? [118, 84, 58] : [158, 122, 96];
  const { ball } = trims(look);
  const SHADES = [0.42, 0.58, 0.76];

  /** Four needles of a twig that runs along `a`. */
  const needles = (g: Pen, q: Rand, x: number, y: number, a: number, length: number, strength: number) => {
    g.lineWidth = 0.6;
    for (const side of [-1, 1])
      for (let i = 0; i < 2; i++) {
        const b = a + side * (0.45 + q() * 0.55);
        const l = length * (0.65 + q() * 0.6);
        g.strokeStyle = tone(SHADES[Math.floor(q() * 3)] * strength, pine);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + Math.cos(b) * l, y + Math.sin(b) * l);
        g.stroke();
      }
  };

  const hangingBall = (g: Pen, x: number, y: number, i: number) => {
    g.strokeStyle = tone(0.7, warm);
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x, y + 3);
    g.stroke();
    ball(g, x, y + 5.2, 2.5, i);
  };
  const sagging = ({ box }: Part) => {
    const swags = Math.max(1, Math.round(box.w / 170));
    return (x: number) => box.h / 2 + Math.sin((x / box.w) * Math.PI * swags) ** 2 * 3.2;
  };
  /** Along a section's line, with berries and small balls in turn. */
  const across = (part: Part): Drawing => {
    const { box, index } = part;
    const hang = sagging(part);
    return {
      area: around(box, 12),
      still: (g) => {
        const q = seeded(21 + index);
        for (let x = 0; x < box.w; x += 1.5) needles(g, q, x, hang(x), (q() < 0.5 ? 0 : Math.PI) + (q() - 0.5) * 0.4, 4.6, 0.95);
        for (let x = 30, i = index; x < box.w - 8; x += 108, i++) {
          if (i % 2) {
            hangingBall(g, x, hang(x) + 1, i >> 1);
            continue;
          }
          berry(g, x, hang(x) + 0.4);
          berry(g, x + 2.8, hang(x) + 1.4, 1.3);
          berry(g, x + 1.2, hang(x) - 1.8, 1.3);
        }
      },
    };
  };
  /** Where a string of lights has its bulbs along a section's line. */
  const bulbsAcross = (part: Part): Bulb[] => {
    const hang = sagging(part);
    return Array.from({ length: Math.max(0, Math.floor((part.box.w - 24) / 27) + 1) }, (_, i) => ({ x: 16 + i * 27, y: hang(16 + i * 27) + 0.6 }));
  };

  /** Down the left of a series' parts hangs a thin strand of it, with a sprig of holly at each part that is read. */
  const down = (part: Part) =>
    besideParts(part, (g, x, foot, rows, phone) => {
      const hang = (y: number) => x + Math.sin(y * 0.045) * (phone ? 0.8 : 1.3);
      const q = seeded(5);
      g.lineWidth = 0.6;
      for (let y = -4; y < foot + 3; y += 1.15) {
        const side = q() < 0.5 ? -1 : 1;
        const a = Math.PI / 2 - side * (0.45 + q() * 0.55);
        const long = 2.6 + q() * 2;
        g.strokeStyle = tone(SHADES[Math.floor(q() * 3)], pine);
        g.beginPath();
        g.moveTo(hang(y), y);
        g.lineTo(hang(y) + Math.cos(a) * long, y + Math.sin(a) * long);
        g.stroke();
      }
      g.strokeStyle = tone(0.5, twig);
      g.lineWidth = 0.7;
      g.beginPath();
      for (let y = -6; y < foot; y += 3) g.lineTo(hang(y), y);
      g.stroke();
      for (const { y, read } of rows) if (read) sprig(g, hang(y), y - 1, phone ? 0.7 : 0.86);
    });

  return { needles, across, bulbsAcross, down };
}
