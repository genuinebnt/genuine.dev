import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { partyInks } from "./inks";

export function fireworks(look: Look) {
  const { cream } = partyInks(look);

  /** Fine curved streaks that slow down and sink, a second ring inside. `p` is its age, 0 to 1. */
  const burst = (g: Pen, x: number, y: number, R: number, p: number, k: Rgb, seed: number) => {
    const q = seeded(seed),
      n = 30,
      e = 1 - (1 - p) ** 2.6,
      f = Math.min(1, (1 - p) * 1.7),
      // Burnt out, a streak is only its ember: a pale line would hang in the sky like a spoke.
      tail = 0.34 * Math.min(1, (1 - p) * 2) ** 1.6;
    for (let i = 0; i < n; i++) {
      const A = (i / n) * TAU + q() * 0.12,
        l = R * (i % 3 === 2 ? 0.6 : 1) * (0.86 + q() * 0.2),
        at = (u: number): [number, number] => [x + Math.cos(A) * l * u, y + Math.sin(A) * l * u + p * p * R * 0.34 * u];
      g.strokeStyle = `rgba(${i % 3 === 2 ? cream : k},${f * 0.8})`;
      g.lineWidth = 0.75;
      g.beginPath();
      g.moveTo(...at(Math.max(0, e - tail)));
      g.lineTo(...at(e));
      g.stroke();
      const [X, Y] = at(e);
      g.fillStyle = `rgba(${i % 3 === 2 ? k : cream},${f})`;
      g.beginPath();
      g.arc(X, Y, 0.85, 0, TAU);
      g.fill();
      if (p > 0.4 && i % 2) {
        const [U, V] = at(e * 0.8);
        g.fillStyle = `rgba(${k},${f * 0.6 * q()})`;
        g.beginPath();
        g.arc(U + (q() - 0.5) * 3, V + 4 * p, 0.55, 0, TAU);
        g.fill();
      }
    }
    glow(g, x, y, R * 1.1, k, 0.16 * f);
  };

  return { burst };
}
