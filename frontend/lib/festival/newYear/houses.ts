import { TAU, seeded, type Look, type Pen, type Rand } from "../look";
import { EVENING_LAMP } from "../twilight";
import { partyInks } from "./inks";

/** The hotel behind the quay, wide and flat enough for the figures of the year to stand on: its left wall, its width and its roof. */
export const HOTEL = { x: 1197, w: 63, top: 101 };

/** Rows of town houses, and the hotel among them. */
export function houses(look: Look) {
  const { light, tone, isLit } = look;
  const { lamp } = partyInks(look);

  /** The windows of a house from `x` to `x` + `w`, under a roof at `y`. `shade` is how dark its walls are. */
  const windows = (g: Pen, glass: Rand, { x, y, w, base }: { x: number; y: number; w: number; base: number }, shade: number, lit: readonly [day: number, night: number]) => {
    for (let a = x + 1.8; a < x + w - 2; a += 2.9)
      for (let b = y + 3; b < base - 2.5; b += 4) {
        const [chance, bright] = [glass(), glass()];
        if (chance < lit[1] && isLit(a + b)) {
          g.fillStyle = `rgba(${light ? EVENING_LAMP : lamp},${0.55 + bright * 0.4})`;
          g.fillRect(a, b, 1.35, 2);
        } else if (light && chance < lit[0]) {
          g.fillStyle = tone(0.3, [96, 122, 150]);
          g.fillRect(a, b, 1.35, 2);
        } else if (bright < 0.55) {
          g.fillStyle = light ? tone(shade * 1.5) : tone(shade * 0.55);
          g.fillRect(a, b, 1.35, 2);
        }
      }
  };

  /** Seen over the roofs of the houses before it. */
  const hotel = (g: Pen, base: number, shade: number, lit: readonly [day: number, night: number]) => {
    const { x, w, top } = HOTEL;
    g.fillStyle = tone(shade);
    g.fillRect(x, top, w, base - top);
    g.fillStyle = tone(shade * 1.35);
    g.fillRect(x - 1.4, top - 0.4, w + 2.8, 1.6);
    windows(g, seeded(77), { x: x + 0.8, y: top + 1, w, base }, shade, lit);
  };

  /** Gables, flat roofs with tanks, domes, stepped tops and spires, standing on `base` from x0 to x1. `lit` is the share of the windows with somebody behind them, by day and by night: those of the night light up. */
  const row = (
    g: Pen,
    seed: number,
    x0: number,
    x1: number,
    base: number,
    h0: number,
    h1: number,
    k: number,
    lit: readonly [day: number, night: number],
    tall: (x: number) => number = () => 1,
  ) => {
    const q = seeded(seed);
    // The windows have their own chances: more of them are lit at night, and the houses must be the same ones by day.
    const glass = seeded(seed + 500);
    let x = x0;
    while (x < x1) {
      const w = 9 + q() * 13,
        h = (h0 + q() * (h1 - h0)) * tall(x),
        y = base - h,
        z = q(),
        kk = k * (0.86 + q() * 0.28),
        col = tone(kk),
        dk = tone(kk * 1.35);
      g.fillStyle = col;
      g.fillRect(x, y, w + 0.4, h + 1);
      if (z < 0.3) {
        g.beginPath();
        g.moveTo(x - 0.8, y + 0.3);
        g.lineTo(x + w / 2, y - w * 0.55);
        g.lineTo(x + w + 0.8, y + 0.3);
        g.fill();
        if (q() < 0.6) {
          g.fillRect(x + w * 0.68, y - w * 0.46, w * 0.14, w * 0.4);
        }
      } else if (z < 0.46) {
        g.beginPath();
        g.ellipse(x + w / 2, y + 0.4, w * 0.42, w * 0.42, 0, Math.PI, TAU);
        g.fill();
        g.fillRect(x + w / 2 - 0.4, y - w * 0.72, 0.8, w * 0.36);
      } else if (z < 0.62) {
        g.fillRect(x + w * 0.18, y - 3, w * 0.64, 3.4);
        g.fillRect(x + w * 0.34, y - 5.6, w * 0.32, 3);
      } else if (z < 0.76) {
        g.fillRect(x + w * 0.55, y - 5.4, w * 0.26, 4);
        g.strokeStyle = col;
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(x + w * 0.58, y);
        g.lineTo(x + w * 0.6, y - 2);
        g.moveTo(x + w * 0.78, y);
        g.lineTo(x + w * 0.76, y - 2);
        g.stroke();
        g.beginPath();
        g.moveTo(x + w * 0.52, y - 5.2);
        g.lineTo(x + w * 0.68, y - 7.8);
        g.lineTo(x + w * 0.84, y - 5.2);
        g.fill();
      } else if (z < 0.86) {
        g.beginPath();
        g.moveTo(x + w * 0.2, y + 0.3);
        g.lineTo(x + w * 0.5, y - w * 1.15);
        g.lineTo(x + w * 0.8, y + 0.3);
        g.fill();
      }
      g.fillStyle = dk;
      g.fillRect(x - 0.5, y - 0.2, w + 1, 0.9);
      windows(g, glass, { x, y, w, base }, kk, lit);
      x += w + (q() < 0.2 ? 1.6 : 0);
    }
  };
  return { row, hotel };
}
