import { TAU, seeded, type Look, type Pen } from "./look";

/** Snow on a gust from the left, thickest in its middle. */
export function flurry({ light, tone }: Look) {
  return (g: Pen, w: number, h: number, p: number) => {
    const q = seeded(64);
    g.fillStyle = light ? "#ffffff" : tone(0.95, [235, 242, 250]);
    g.strokeStyle = g.fillStyle;
    for (let i = 0; i < 260; i++) {
      const [a, b, c, d] = [q(), q(), q(), q()];
      const x = (p * 1.9 - 0.45 + (a - 0.5) * 0.7) * w;
      const y = h * (0.08 + b * 0.8) + (x / w - 0.5) * h * 0.16 + Math.sin(x * 0.011 + c * 6) * 16;
      const R = 0.7 + d * d * 2.6;
      g.globalAlpha = (0.3 + d * 0.6) * Math.max(0, 1 - Math.abs(a - 0.5) * 1.6);
      if (R > 2.4) {
        g.lineWidth = 0.7;
        g.beginPath();
        for (let k = 0; k < 6; k++) {
          const t = (k * TAU) / 6 + c * 3;
          g.moveTo(x, y);
          g.lineTo(x + Math.cos(t) * R * 1.7, y + Math.sin(t) * R * 1.7);
          for (const s of [-0.5, 0.5]) {
            g.moveTo(x + Math.cos(t) * R, y + Math.sin(t) * R);
            g.lineTo(x + Math.cos(t) * R + Math.cos(t + s) * R * 0.6, y + Math.sin(t) * R + Math.sin(t + s) * R * 0.6);
          }
        }
        g.stroke();
        continue;
      }
      g.beginPath();
      g.arc(x, y, R * 0.8, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };
}
