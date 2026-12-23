import { TAU, glow, seeded, type Look, type Pen } from "../look";
import { fill } from "../pen";
import { lunarInks } from "./inks";

/** The old palace buildings: halls with curved roofs of gold tiles, a pagoda, a long red wall on white stone. */
export function palace(look: Look) {
  const { light, tone } = look;
  const { red, deep, gold, stone, lamp, wall, tile, jade } = lunarInks(look);
  const lit = light ? tone(0.42, [214, 160, 96]) : "rgb(255,206,132)";
  const lacquer = tone(light ? 0.8 : 0.5, red);
  const dark = tone(light ? 0.84 : 0.34, deep);
  const glaze = tone(light ? 0.74 : 0.5, gold);
  const glazeLine = tone(light ? 0.98 : 0.3, light ? [138, 92, 30] : gold);
  const glazeEdge = tone(light ? 0.44 : 0.84, light ? [250, 214, 130] : gold);
  const marble = tone(light ? 0.36 : 0.4, stone);
  const marbleLine = tone(light ? 0.72 : 0.2, stone);

  type Tiles = { face: string; seam: string; edge: string };
  const GOLD: Tiles = { face: glaze, seam: glazeLine, edge: glazeEdge };
  const GREY: Tiles = { face: tone(light ? 0.76 : 0.36, tile), seam: tone(light ? 0.98 : 0.2, tile), edge: tone(light ? 0.4 : 0.66, tile) };

  /**
   * A hipped roof around `cx`: `half` wide to the tips of its eaves and `top` at the ridge, `high` from eaves to ridge. The slope is hollow
   * and the corners sweep up by `lift`, which is what makes such a roof look light.
   */
  const roof = (g: Pen, cx: number, eaves: number, half: number, top: number, high: number, lift: number, tiles: Tiles) => {
    const ridge = eaves - high;
    // How high the eaves are at a share of the half width, and where the slope is above it.
    const under = (s: number) => eaves - lift * Math.abs(s) ** 4.5;
    const slope = (s: number, v: number) => {
      const x = cx + s * (half + (top - half) * v ** 0.62);
      return [x, under(s) + (ridge - under(s)) * v] as const;
    };
    g.fillStyle = tiles.face;
    g.beginPath();
    for (let s = -1; s <= 1.001; s += 0.05) g.lineTo(...slope(s, 0));
    for (let v = 0; v <= 1.001; v += 0.1) g.lineTo(...slope(1, v));
    for (let v = 1; v >= -0.001; v -= 0.1) g.lineTo(...slope(-1, v));
    g.closePath();
    g.fill();
    const rows = Math.max(6, Math.round(half / 1.7));
    g.strokeStyle = tiles.seam;
    g.lineWidth = 0.36;
    g.globalAlpha = 0.75;
    g.beginPath();
    for (let i = -rows + 1; i < rows; i++) {
      g.moveTo(...slope(i / rows, 0.02));
      for (let v = 0.2; v <= 0.97; v += 0.19) g.lineTo(...slope(i / rows, v));
    }
    g.stroke();
    g.globalAlpha = 1;
    // Round tile ends along the eaves.
    g.fillStyle = tiles.edge;
    g.beginPath();
    for (let i = -rows; i <= rows; i++) {
      const [x, y] = slope(i / rows, 0);
      g.moveTo(x + 0.62, y + 0.2);
      g.arc(x, y + 0.2, 0.62, 0, TAU);
    }
    g.fill();
    // The ridges, with a row of small beasts on each corner.
    g.strokeStyle = tiles.edge;
    g.lineWidth = 1.1;
    for (const m of [-1, 1]) {
      g.beginPath();
      for (let v = 0; v <= 1.001; v += 0.1) g.lineTo(...slope(m, v));
      g.stroke();
      if (half < 30) continue;
      g.fillStyle = tiles.edge;
      for (let i = 0; i < 4; i++) {
        const [x, y] = slope(m, 0.03 + i * 0.055);
        g.beginPath();
        g.ellipse(x, y - 1.4, 0.55, 1.150, m * 0.3, 0, TAU);
        g.fill();
      }
    }
    g.fillStyle = tiles.edge;
    g.fillRect(cx - top - 0.5, ridge - 1.8, top * 2 + 1, 2.4);
    g.strokeStyle = tiles.seam;
    g.lineWidth = 0.35;
    g.beginPath();
    g.moveTo(cx - top, ridge - 0.5);
    g.lineTo(cx + top, ridge - 0.5);
    g.stroke();
    if (top > 8)
      for (const m of [-1, 1]) {
        g.save();
        g.translate(cx + m * top, ridge);
        g.scale(m * Math.min(1, half / 80), Math.min(1, half / 80));
        fill(g, tiles.edge, "M-4 .6 C-3.500 -3 -1.500 -6 1.500 -7.500 C3 -8 3.500 -6.500 2.400 -6 C1.200 -5.400 1.600 -4.400 2.400 -3.600 C3.200 -2.500 2.800 -.6 1.600 .6 Z");
        g.restore();
      }
  };

  /** The painted brackets under the eaves: blue and green with gilt. */
  const brackets = (g: Pen, x0: number, x1: number, y: number, h: number) => {
    g.fillStyle = tone(light ? 0.7 : 0.36, jade);
    g.fillRect(x0, y, x1 - x0, h);
    g.fillStyle = tone(light ? 0.86 : 0.6, gold);
    for (let x = x0 + 1.6; x < x1 - 1; x += 3.4) {
      g.beginPath();
      g.moveTo(x - 1.150, y);
      g.lineTo(x + 1.150, y);
      g.lineTo(x, y + h * 0.72);
      g.fill();
    }
  };

  /** One storey between its columns: lattice doors with light behind them. */
  const storey = (g: Pen, x0: number, x1: number, top: number, foot: number, bays: number, glowing: number) => {
    const w = (x1 - x0) / bays;
    g.fillStyle = dark;
    g.fillRect(x0, top, x1 - x0, foot - top);
    if (!light) glow(g, (x0 + x1) / 2, (top + foot) / 2 + 3, (x1 - x0) * 0.62, lamp, glowing);
    for (let i = 0; i < bays; i++) {
      const x = x0 + i * w + 1.6;
      const W = w - 3.2;
      g.fillStyle = lit;
      g.globalAlpha = light ? 0.8 : 0.9;
      g.fillRect(x, top + 1.6, W, (foot - top) * 0.62);
      g.globalAlpha = 1;
      g.strokeStyle = dark;
      g.lineWidth = 0.4;
      g.beginPath();
      for (let a = x + 1.9; a < x + W; a += 1.9) {
        g.moveTo(a, top + 1.6);
        g.lineTo(a, top + 1.6 + (foot - top) * 0.62);
      }
      for (let b = top + 3.6; b < top + 1.6 + (foot - top) * 0.62; b += 2.2) {
        g.moveTo(x, b);
        g.lineTo(x + W, b);
      }
      g.stroke();
      g.fillStyle = lacquer;
      g.fillRect(x, foot - (foot - top) * 0.3, W, (foot - top) * 0.3);
      g.fillStyle = tone(light ? 0.86 : 0.62, gold);
      g.fillRect(x + W / 2 - 1.2, foot - (foot - top) * 0.2, 2.4, 0.8);
    }
    g.fillStyle = lacquer;
    for (let i = 0; i <= bays; i++) g.fillRect(x0 + i * w - 1.3, top, 2.6, foot - top);
    g.fillStyle = tone(light ? 0.6 : 0.62, light ? [240, 150, 120] : red);
    for (let i = 0; i <= bays; i++) g.fillRect(x0 + i * w - 0.9, top, 0.6, foot - top);
    g.fillStyle = marble;
    for (let i = 0; i <= bays; i++) g.fillRect(x0 + i * w - 1.8, foot - 1.2, 3.6, 1.2);
  };

  /** A terrace of white stone with a rail of carved posts. */
  const terrace = (g: Pen, cx: number, half: number, top: number, h: number, steps: number) => {
    g.fillStyle = marble;
    g.fillRect(cx - half, top, half * 2, h);
    g.strokeStyle = marbleLine;
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(cx - half, top + 1.3);
    g.lineTo(cx + half, top + 1.3);
    g.moveTo(cx - half, top + h - 1);
    g.lineTo(cx + half, top + h - 1);
    for (let x = cx - half + 6; x < cx + half; x += 9) {
      g.moveTo(x, top + 1.3);
      g.lineTo(x, top + h - 1);
    }
    g.stroke();
    g.strokeStyle = g.fillStyle = tone(light ? 0.5 : 0.56, stone);
    g.lineWidth = 0.55;
    g.beginPath();
    for (const side of [-1, 1]) {
      g.moveTo(cx + side * steps, top - 3);
      g.lineTo(cx + side * half, top - 3);
      g.moveTo(cx + side * steps, top - 1.4);
      g.lineTo(cx + side * half, top - 1.4);
    }
    g.stroke();
    for (const side of [-1, 1])
      for (let x = steps; x <= half + 0.1; x += (half - steps) / Math.round((half - steps) / 6)) {
        g.fillRect(cx + side * x - 0.5, top - 3.6, 1, 3.8);
        g.beginPath();
        g.arc(cx + side * x, top - 4.1, 0.8, 0, TAU);
        g.fill();
      }
    // The stairs, wider at the foot.
    g.fillStyle = tone(light ? 0.24 : 0.5, stone);
    g.beginPath();
    g.moveTo(cx - steps + 1, top);
    g.lineTo(cx + steps - 1, top);
    g.lineTo(cx + steps + 2, top + h);
    g.lineTo(cx - steps - 2, top + h);
    g.fill();
    g.strokeStyle = marbleLine;
    g.lineWidth = 0.35;
    g.beginPath();
    for (let y = top + 1.4; y < top + h; y += 1.5) {
      g.moveTo(cx - steps, y);
      g.lineTo(cx + steps, y);
    }
    g.stroke();
  };

  /** The great hall, two roofs high, its foot at `foot`. About 84 tall. */
  const hall = (g: Pen, cx: number, foot: number) => {
    terrace(g, cx, 104, foot - 6, 7, 20);
    terrace(g, cx, 90, foot - 13, 7, 17);
    const floor = foot - 13;
    storey(g, cx - 72, cx + 72, floor - 20, floor, 9, 0.3);
    brackets(g, cx - 74, cx + 74, floor - 23, 3.4);
    roof(g, cx, floor - 22, 90, 62, 15, 7, GOLD);
    storey(g, cx - 56, cx + 56, floor - 44, floor - 37.4, 7, 0.16);
    brackets(g, cx - 58, cx + 58, floor - 47, 3.4);
    roof(g, cx, floor - 46, 76, 40, 22, 8, GOLD);
    // The board with the hall's name, between the two roofs.
    g.fillStyle = tone(light ? 0.86 : 0.5, [52, 78, 142]);
    g.strokeStyle = tone(light ? 0.92 : 0.86, gold);
    g.lineWidth = 0.9;
    g.beginPath();
    g.rect(cx - 4, floor - 47, 8, 10);
    g.fill();
    g.stroke();
    g.fillStyle = tone(0.9, gold);
    for (const y of [-45.4, -41.6]) {
      g.fillRect(cx - 1.6, floor + y, 3.2, 0.7);
      g.fillRect(cx - 1.6, floor + y + 1.150, 3.2, 0.5);
      g.fillRect(cx - 1.6, floor + y + 2.100, 3.2, 0.7);
      g.fillRect(cx - 1.6, floor + y, 0.6, 2.700);
      g.fillRect(cx + 1, floor + y, 0.6, 2.700);
    }
  };

  /** A pagoda with seven roofs, each a little smaller, bells at their corners and rings on its spire. About 128 tall. */
  const pagoda = (g: Pen, cx: number, foot: number) => {
    let y = foot;
    g.fillStyle = marble;
    g.fillRect(cx - 22, foot - 4, 44, 5);
    y -= 4;
    for (let i = 0; i < 7; i++) {
      const half = 14 - i * 1.250;
      const h = 9.4 - i * 0.5;
      g.fillStyle = tone(light ? 0.46 : 0.34, wall);
      g.fillRect(cx - half, y - h, half * 2, h);
      g.fillStyle = lacquer;
      for (const s of [-1, -0.42, 0.42, 1]) g.fillRect(cx + s * half - 0.7, y - h, 1.4, h);
      if (!light) glow(g, cx, y - h / 2, 15, lamp, 0.24);
      g.fillStyle = lit;
      g.beginPath();
      g.roundRect(cx - half * 0.24, y - h + 2, half * 0.48, h - 2, [half * 0.24, half * 0.24, 0, 0]);
      g.fill();
      for (const s of [-1, 1]) g.fillRect(cx + s * half * 0.7 - 1, y - h + 2.8, 2, 2.6);
      // A rail round the gallery.
      g.strokeStyle = tone(light ? 0.86 : 0.6, red);
      g.lineWidth = 0.5;
      g.strokeRect(cx - half - 1.6, y - 2.4, half * 2 + 3.2, 2);
      y -= h;
      const tiles = 5.4 - i * 0.25;
      roof(g, cx, y + 1, half + 8.4, half - 1, tiles, 3.6, GREY);
      g.fillStyle = tone(light ? 0.9 : 0.8, gold);
      for (const s of [-1, 1]) {
        g.beginPath();
        g.arc(cx + s * (half + 8.2), y - 0.7, 0.8, 0, TAU);
        g.fill();
      }
      y -= tiles - 1;
    }
    g.fillStyle = g.strokeStyle = tone(light ? 0.9 : 0.8, gold);
    g.beginPath();
    g.moveTo(cx - 3.4, y);
    g.quadraticCurveTo(cx - 1, y - 2, cx - 0.6, y - 6);
    g.lineTo(cx - 0.3, y - 19);
    g.lineTo(cx + 0.3, y - 19);
    g.lineTo(cx + 0.6, y - 6);
    g.quadraticCurveTo(cx + 1, y - 2, cx + 3.4, y);
    g.fill();
    g.lineWidth = 0.8;
    g.beginPath();
    for (let i = 0; i < 5; i++) {
      g.moveTo(cx - 2.8 + i * 0.4, y - 6 - i * 2.2);
      g.lineTo(cx + 2.8 - i * 0.4, y - 6 - i * 2.2);
    }
    g.stroke();
    g.beginPath();
    g.arc(cx, y - 19, 1.4, 0, TAU);
    g.fill();
  };

  /** The red wall round the palace, under its own small roof. */
  const longWall = (g: Pen, x0: number, x1: number, foot: number, high: number) => {
    const top = foot - high;
    const G = g.createLinearGradient(0, top, 0, foot);
    G.addColorStop(0, tone(light ? 0.62 : 0.3, red));
    G.addColorStop(1, tone(light ? 0.74 : 0.42, deep));
    g.fillStyle = G;
    g.fillRect(x0, top, x1 - x0, high);
    const q = seeded(5);
    g.strokeStyle = dark;
    g.globalAlpha = 0.24;
    g.lineWidth = 0.4;
    g.beginPath();
    for (let i = 0; i < (x1 - x0) / 5; i++) {
      const x = x0 + q() * (x1 - x0);
      const y = top + 5 + q() * (high - 8);
      g.moveTo(x, y);
      g.lineTo(x + 4 + q() * 12, y);
    }
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = marble;
    g.fillRect(x0, foot - 2.4, x1 - x0, 3);
    g.fillStyle = glaze;
    g.beginPath();
    g.moveTo(x0, top - 4);
    g.lineTo(x1, top - 4);
    g.lineTo(x1, top + 1);
    g.lineTo(x0, top + 1);
    g.fill();
    g.strokeStyle = glazeLine;
    g.lineWidth = 0.36;
    g.beginPath();
    for (let x = x0 + 1; x < x1; x += 2.2) {
      g.moveTo(x, top - 3.4);
      g.lineTo(x, top + 0.6);
    }
    g.stroke();
    g.fillStyle = glazeEdge;
    g.fillRect(x0, top - 4.8, x1 - x0, 1.2);
    for (let x = x0 + 1; x < x1; x += 2.2) {
      g.beginPath();
      g.arc(x, top + 1.2, 0.62, 0, TAU);
      g.fill();
    }
  };

  /** A small gate tower, where the wall ends. */
  const tower = (g: Pen, cx: number, foot: number) => {
    longWall(g, cx - 17, cx + 17, foot, 30);
    storey(g, cx - 13, cx + 13, foot - 47, foot - 34.6, 3, 0.2);
    brackets(g, cx - 14, cx + 14, foot - 49, 2.4);
    roof(g, cx, foot - 48, 22, 11, 11, 4.500, GOLD);
    // The arch through it.
    g.fillStyle = tone(light ? 0.5 : 0.62, stone);
    g.beginPath();
    g.roundRect(cx - 5.500, foot - 18, 11, 18, [5.500, 5.500, 0, 0]);
    g.fill();
    g.fillStyle = light ? tone(0.8, deep) : lit;
    g.beginPath();
    g.roundRect(cx - 4.200, foot - 16.600, 8.400, 16.600, [4.200, 4.200, 0, 0]);
    g.fill();
  };

  return { hall, pagoda, longWall, tower };
}
