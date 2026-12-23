import { TAU, seeded, type Box, type Look, type Pen } from "../look";
import { winterInks } from "./inks";

/** Frost and snow crystals. */
export function crystals(look: Look) {
  const { light, tone } = look;
  const { ice: ICE, snow: SN, frostInk } = winterInks(look);

  /** A fern of ice: a stem with barbs at sixty degrees, each barb with its own. */
  const fern = (g: Pen, x: number, y: number, a: number, l: number, d = 2) => {
    const n = Math.max(3, Math.floor(l / 2.8));
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    g.stroke();
    for (let i = 1; i < n; i++) {
      const u = i / n,
        X = x + Math.cos(a) * l * u,
        Y = y + Math.sin(a) * l * u,
        L = l * 0.42 * (1 - u) * (i % 2 ? 1 : 0.7) + 0.8;
      for (const s of [1, -1]) {
        const b = a + s * 1.05;
        if (d > 1 && L > 5) fern(g, X, Y, b, L, d - 1);
        else {
          g.beginPath();
          g.moveTo(X, Y);
          g.lineTo(X + Math.cos(b) * L, Y + Math.sin(b) * L);
          g.stroke();
        }
      }
    }
  };

  /** Frost along the top of a box: a crust with needles, thick at one end. `fr` is how far fronds spread from that corner into it; `al` how much is left. */
  const frost = (g: Pen, b: Box, seed: number, fr = 1, al = 1) => {
    const q = seeded(seed * 53 + 1),
      right = q() < 0.55,
      n = Math.floor(Math.min(150, b.w * 0.36));
    g.save();
    g.globalAlpha = al;
    for (let i = 0; i < n; i++) {
      const u = (i / n) ** 1.2,
        x = right ? b.x + b.w - b.r * 0.7 - u * n * 1.4 : b.x + b.r * 0.7 + u * n * 1.4,
        h = (1.2 + q() * 3.4) * (1 - u * 0.7);
      g.strokeStyle = light ? tone(0.3 + q() * 0.4, ICE) : tone(0.5 + q() * 0.4, SN);
      g.lineWidth = 0.6;
      const l = (q() - 0.5) * 2.4;
      g.beginPath();
      g.moveTo(x, b.y + 0.4);
      g.lineTo(x + l, b.y - h);
      if (h > 2.6) {
        g.moveTo(x + l * 0.5, b.y - h * 0.5);
        g.lineTo(x + l * 0.5 + 1.2, b.y - h * 0.5 - 1.2);
        g.moveTo(x + l * 0.5, b.y - h * 0.5);
        g.lineTo(x + l * 0.5 - 1.2, b.y - h * 0.5 - 1.2);
      }
      g.stroke();
    }
    if (fr && b.h > 50) {
      const s = right ? -1 : 1,
        X = right ? b.x + b.w - b.r * 0.28 : b.x + b.r * 0.28,
        Y = b.y + b.r * 0.28,
        L = (b.h < 130 ? 11 : Math.min(30, b.h * 0.22)) * fr;
      g.beginPath();
      g.roundRect(b.x, b.y, b.w, b.h, b.r);
      g.clip();
      g.lineWidth = 0.5;
      g.strokeStyle = frostInk;
      g.globalAlpha = al * (light ? 0.62 : 0.5);
      for (let i = 0; i < 6; i++) {
        const a = 0.1 + i * 0.265;
        fern(g, X, Y, s > 0 ? a : Math.PI - a, L * (i === 0 || i === 5 ? 1.25 : 0.62 + q() * 0.36));
      }
    }
    g.restore();
  };

  /** One six-armed flake. */
  const flake = (g: Pen, x: number, y: number, R: number, rot: number, a = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.globalAlpha *= a;
    g.strokeStyle = light ? tone(0.72, ICE) : tone(0.8, SN);
    g.lineWidth = 0.65;
    for (let i = 0; i < 6; i++) {
      g.rotate(TAU / 6);
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(0, -R);
      if (R > 2.2)
        for (const u of [0.45, 0.7]) {
          g.moveTo(0, -R * u);
          g.lineTo(R * 0.24, -R * (u + 0.24));
          g.moveTo(0, -R * u);
          g.lineTo(-R * 0.24, -R * (u + 0.24));
        }
      g.stroke();
    }
    g.restore();
  };

  return { fern, frost, flake };
}
