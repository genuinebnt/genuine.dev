import { TAU, type Look, type Pen, type Rand } from "../look";
import { easterInks } from "./inks";

/** What grows. */
export function meadow(look: Look) {
  const { light, tone } = look;
  const { paints: INK, grass: GR } = easterInks(look);

  /** A tuft of `n` blades. */
  const blades = (g: Pen, x: number, y: number, n: number, h: number, q: Rand, k = 1, sway = 0) => {
    for (let i = 0; i < n; i++) {
      const X = x + (q() - 0.5) * n * 1.5,
        l = h * (0.5 + q() * 0.7),
        b = (q() - 0.5) * l * 0.7 + sway * l * 0.2;
      g.strokeStyle = tone((light ? 0.5 : 0.42) * k + q() * 0.35 * k, GR);
      g.lineWidth = 0.6 + q() * 0.45;
      g.beginPath();
      g.moveTo(X, y);
      g.quadraticCurveTo(X + b * 0.15, y - l * 0.6, X + b, y - l);
      g.stroke();
    }
  };

  /** A daisy, or a tulip in one of four colours when `kind` is 1 to 4. */
  const daisy = (g: Pen, x: number, y: number, h: number, R: number, q: Rand, kind = 0, k = 1) => {
    const b = (q() - 0.5) * h * 0.3,
      X = x + b,
      Y = y - h;
    g.strokeStyle = tone(0.8 * k, GR);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + b * 0.2, y - h * 0.6, X, Y);
    g.stroke();
    if (kind === 0) {
      g.fillStyle = light ? "#fff" : tone(0.9 * k, [244, 244, 250]);
      g.strokeStyle = light ? "rgba(110,120,150,.6)" : "rgba(0,0,0,0)";
      g.lineWidth = 0.25;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU;
        g.beginPath();
        g.ellipse(X + Math.cos(a) * R * 0.66, Y + Math.sin(a) * R * 0.5, R * 0.42, R * 0.2, a, 0, TAU);
        g.fill();
        g.stroke();
      }
      g.fillStyle = tone(0.95 * k, INK.y);
      g.beginPath();
      g.ellipse(X, Y, R * 0.36, R * 0.3, 0, 0, TAU);
      g.fill();
    } else {
      // tulip
      const C = [INK.p, INK.y, INK.o, INK.l][kind - 1];
      for (const m of [-1, 1]) {
        g.fillStyle = tone(0.72 * k, GR);
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(x + m * R * 1.1, y - h * 0.3, x + m * R * 1.25, y - h * 0.72);
        g.quadraticCurveTo(x + m * R * 0.2, y - h * 0.4, x, y);
        g.fill();
      }
      g.fillStyle = tone((light ? 0.8 : 0.62) * k, C);
      g.beginPath();
      g.moveTo(X - R * 0.8, Y - R * 0.7);
      g.quadraticCurveTo(X - R * 0.9, Y + R * 0.8, X, Y + R * 0.9);
      g.quadraticCurveTo(X + R * 0.9, Y + R * 0.8, X + R * 0.8, Y - R * 0.7);
      g.lineTo(X + R * 0.36, Y - R * 0.2);
      g.lineTo(X, Y - R * 1.1);
      g.lineTo(X - R * 0.36, Y - R * 0.2);
      g.closePath();
      g.fill();
      g.fillStyle = tone(k * 0.98, C);
      g.beginPath();
      g.moveTo(X - R * 0.42, Y - R * 0.2);
      g.quadraticCurveTo(X - R * 0.5, Y + R * 0.7, X, Y + R * 0.86);
      g.quadraticCurveTo(X + R * 0.5, Y + R * 0.7, X + R * 0.42, Y - R * 0.2);
      g.quadraticCurveTo(X + R * 0.1, Y - R * 0.6, X, Y - R * 1.1);
      g.quadraticCurveTo(X - R * 0.1, Y - R * 0.6, X - R * 0.42, Y - R * 0.2);
      g.fill();
    }
  };

  return { blades, daisy };
}
