import { TAU, glow, type Pen, type Rgb } from "../look";
import { mix } from "../paint";
import type { Mega } from "./inks";

const FONT = "ui-sans-serif, system-ui, 'Helvetica Neue', Arial, sans-serif";
export type Board = { x: number; y: number; says: string; size: number; ink: Rgb; isOn?: boolean; /** One letter that has gone dark. */ dead?: number };

/** What the city writes on its walls. After dark a sign is light; by day it is paint on a dark board. */
export function megaSigns(mega: Mega) {
  const { light, ink, c, shine, box } = mega;
  /** The colour of letters that are read: bright after dark, and by day nearly white wherever there is a dark board behind them. */
  const lit = (tint: Rgb, onBoard = true) => `rgb(${mix(tint, [255, 255, 255], light ? (onBoard ? 0.78 : 0) : 0.3).map(Math.round)})`;
  const letter = (g: Pen, one: string, x: number, y: number, size: number, tint: Rgb, on: boolean) => {
    g.font = `800 ${size}px ${FONT}`;
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (on && !light) glow(g, x, y, size * 1.3, tint, 0.4);
    g.fillStyle = on ? lit(tint) : shine(tint, light ? 0.3 : 0.26);
    g.fillText(one, x, y + size * 0.05);
  };
  const board = (g: Pen, x: number, y: number, w: number, h: number, r = 1.2) => {
    g.fillStyle = light ? c(ink.line, 0.86) : c(ink.steel, 0, 0.12);
    g.beginPath();
    g.roundRect(x, y, w, h, r);
    g.fill();
  };
  /** Letters under each other on a board that hangs from a wall: its top is at x, y. */
  const upright = (g: Pen, { x, y, says, size, ink: tint, isOn = light, dead = -1 }: Board) => {
    const step = size * 1.04;
    board(g, x - size * 0.62, y, size * 1.24, step * says.length + size * 0.4);
    g.strokeStyle = shine(tint, isOn ? (light ? 0.9 : 0.8) : 0.3);
    g.lineWidth = Math.max(0.5, size * 0.07);
    g.stroke();
    [...says].forEach((one, i) => letter(g, one, x, y + size * 0.2 + step * (i + 0.5), size, tint, isOn && i !== dead));
  };
  /** Words along a wall, their middle at x, y. */
  const along = (g: Pen, { x, y, says, size, ink: tint, isOn = light }: Board, hasBoard = true) => {
    g.font = `800 ${size}px ${FONT}`;
    const w = g.measureText(says).width || says.length * size * 0.62;
    if (hasBoard) {
      board(g, x - w / 2 - size * 0.4, y - size * 0.72, w + size * 0.8, size * 1.44);
      if (light) {
        g.strokeStyle = shine(tint, 0.9);
        g.lineWidth = Math.max(0.5, size * 0.08);
        g.stroke();
      }
    }
    if (isOn && !light) glow(g, x, y, w * 0.7, tint, 0.26);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillStyle = isOn ? lit(tint, hasBoard) : shine(tint, 0.35);
    g.fillText(says, x, y + size * 0.05);
  };
  /** A bowl of noodles, `s` across, its foot at x, y. */
  const bowl = (g: Pen, x: number, y: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s / 20, s / 20);
    g.fillStyle = `rgb(${ink.red})`;
    g.fill(new Path2D("M-10-8L10-8C10-3 6 0 3 0L-3 0C-6 0-10-3-10-8Z"));
    g.fillStyle = `rgb(${ink.sign})`;
    g.fill(new Path2D("M-9-8C-8-11-4-11.4-2-10C1-12 7-11.4 9-8Z"));
    g.strokeStyle = `rgba(${light ? [150, 60, 20] : [120, 40, 20]},.8)`;
    g.lineWidth = 0.7;
    g.stroke(new Path2D("M-7-8.4C-5-10.4-3-9.6-1-8.4M0-8.4C2-10.6 5-10.2 7-8.4"));
    g.strokeStyle = `rgb(${ink.cloth})`;
    g.lineWidth = 1.1;
    g.stroke(new Path2D("M2-9.4L11-17M4-9.2L13-15.6"));
    g.fillStyle = `rgb(${ink.cloth})`;
    g.beginPath();
    g.arc(-4.4, -9.4, 2, 0, TAU);
    g.fill();
    g.restore();
  };
  /** A wall that is a screen, as wide as ten homes. */
  const screen = (g: Pen, x: number, y: number, w: number, h: number, tint: Rgb, isOn: boolean) => {
    if (!light && isOn) glow(g, x + w / 2, y + h / 2, w * 1.1, tint, 0.24);
    box(g, x - 1, y - 1, w + 2, h + 2, c(ink.line, 0.8, 0.2));
    const G = g.createLinearGradient(0, y, 0, y + h);
    G.addColorStop(0, isOn ? shine(tint, light ? 0.55 : 0.5) : c(ink.steel, 0.5, 0.2));
    G.addColorStop(1, isOn ? shine(tint, light ? 0.25 : 0.16) : c(ink.steel, 0.4, 0.16));
    g.fillStyle = light ? c(ink.cloth, 0.6) : c(ink.steel, 0, 0.1);
    g.fillRect(x, y, w, h);
    g.fillStyle = G;
    g.fillRect(x, y, w, h);
  };
  return { upright, along, bowl, screen, letter };
}
export type MegaSigns = ReturnType<typeof megaSigns>;
