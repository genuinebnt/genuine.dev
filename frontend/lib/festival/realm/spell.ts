import { TAU, glow, type Look, type Pen } from "../look";
import type { Runes } from "./runes";

/** The spell the mages are casting over the lake, seen a little from below. */
export const SPELL = { x: 1196, y: 54, rx: 64, ry: 25 };
/** One rune for each finished post, until the ring is whole. */
export const RUNES = 16;

/** A ring of runes in the sky. Each finished post adds one, and the last wakes what the spell was for. */
export function spell(look: Look, { ink, rune, spark }: Runes) {
  const { light, finished } = look;
  const lit = Math.min(RUNES, finished);
  const done = lit / RUNES;
  const { x, y, rx, ry } = SPELL;
  /** Where rune `i` is once the ring has turned by `turn`. */
  const place = (i: number, turn: number) => {
    const a = (i / RUNES) * TAU + turn - Math.PI / 2;
    return [x + Math.cos(a) * rx, y + Math.sin(a) * ry, 0.8 + 0.2 * Math.sin(a)] as const;
  };
  const oval = (g: Pen, k: number, width: number, alpha: number, from = 0, to = TAU) => {
    g.strokeStyle = `rgba(${ink.magic},${alpha})`;
    g.lineWidth = width;
    g.beginPath();
    g.ellipse(x, y, rx * k, ry * k, 0, from, to);
    g.stroke();
  };

  const still = (g: Pen) => {
    glow(g, x, y, 84, ink.magic, (light ? 0.14 : 0.2) * (0.35 + done * 0.65));
    oval(g, 1.16, 0.9, light ? 0.62 : 0.6);
    oval(g, 0.84, 0.7, light ? 0.5 : 0.5);
    // A flower with a petal for each of the five peoples, inside the ring.
    g.strokeStyle = `rgba(${ink.rune},${(light ? 0.4 : 0.42) + done * 0.4})`;
    g.lineWidth = 0.5;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU - Math.PI / 2;
      const [cx, cy] = [x + Math.cos(a) * rx * 0.42, y + Math.sin(a) * ry * 0.42];
      g.moveTo(cx + rx * 0.42, cy);
      g.ellipse(cx, cy, rx * 0.42, ry * 0.42, 0, 0, TAU);
    }
    g.stroke();
  };
  const move = (g: Pen, turn: number) => {
    for (let i = 0; i < RUNES; i++) {
      const [px, py, s] = place(i, turn);
      rune(g, i, px, py, 8.4 * s, i < lit ? 1 : 0, i % 4 === 3 ? ink.gold : ink.rune);
    }
    for (let i = 0; i < 4; i++) {
      const a = -turn * 3 + (i / 4) * TAU;
      spark(g, x + Math.cos(a) * rx * 1.16, y + Math.sin(a) * ry * 1.16, 1.5, ink.gold, 0.85);
    }
  };
  return { still, move, lit, done };
}
