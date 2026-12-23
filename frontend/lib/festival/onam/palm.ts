import { TAU, seeded, type Look, type Pen } from "../look";
import { onamInks } from "./inks";

/** Coconut palms, and what is made of their youngest leaves. */
export function palms(look: Look) {
  const { light, tone } = look;
  const { frond: green, sun, trunk } = onamInks(look);
  /** A palm frond from x, y: its rib leaves along `a` and bends down with its own weight, with leaflets hanging off both sides. */
  const frond = (g: Pen, x: number, y: number, a: number, l: number, { strength = 1, seed = 1, droop = 0.55, sunny = false } = {}) => {
    const q = seeded(seed * 97 + 3);
    const n = Math.max(12, Math.round(l / (l > 90 ? 3.1 : 1.7)));
    const rib: [number, number, number][] = [];
    let [px, py, b] = [x, y, a];
    // Which way it falls: a frond that points left turns the other way round.
    const falls = Math.cos(a) >= 0 ? 1 : -1;
    for (let i = 0; i <= n; i++) {
      rib.push([px, py, b]);
      const u = i / n;
      b += (falls * droop * (0.5 + u * 1.7)) / n * (Math.cos(b) * falls > -0.2 ? 1 : 0.2);
      px += (Math.cos(b) * l) / n;
      py += (Math.sin(b) * l) / n;
    }
    const back = tone(strength * (light ? 0.8 : 0.36), green);
    const front = tone(strength * (light ? 0.92 : 0.52), sunny ? sun : green);
    for (const [side, ink] of [[-1, back], [1, front]] as const) {
      g.strokeStyle = ink;
      g.beginPath();
      for (let i = Math.round(n * 0.12); i < n; i++) {
        const u = i / n;
        const [X, Y, B] = rib[i];
        const long = l * 0.3 * Math.sin((0.16 + u * 0.8) * Math.PI) ** 0.6 * (0.86 + q() * 0.28);
        const lean = B + side * falls * (0.95 - u * 0.45) + (q() - 0.5) * 0.12;
        const [ex, ey] = [X + Math.cos(lean) * long, Y + Math.sin(lean) * long + long * 0.3];
        g.moveTo(X, Y);
        g.quadraticCurveTo(X + Math.cos(lean) * long * 0.55, Y + Math.sin(lean) * long * 0.55, ex, ey);
      }
      g.lineWidth = l > 90 ? 1.5 : Math.max(0.45, l * 0.0135);
      g.stroke();
    }
    g.strokeStyle = tone(strength * (light ? 0.62 : 0.6), sun);
    g.lineWidth = Math.max(0.5, l * 0.014);
    g.beginPath();
    for (const [X, Y] of rib) g.lineTo(X, Y);
    g.stroke();
  };
  /** A coconut palm with its foot at x, y; its slim ringed trunk leans to `lean` at the top. */
  const palm = (g: Pen, x: number, y: number, high: number, lean: number, seed: number, strength = 1) => {
    const q = seeded(seed);
    const at = (u: number): [number, number] => [x + lean * Math.max(0, u) ** 1.7, y - high * u];
    const w = (u: number) => Math.max(0.7, high * 0.03) * (1 - u * 0.45) * (u < 0.08 ? 1.6 - u * 7.5 : 1);
    const crown = at(1);
    const R = 14 + high * 0.33;
    const spread = [-2.95, -2.5, -2.1, -1.75, -1.35, -0.95, -0.55, -0.12, 0.35, 2.8];
    spread.forEach((a, i) => i % 2 && frond(g, crown[0], crown[1], a + (q() - 0.5) * 0.2, R * (0.82 + q() * 0.2), { strength: strength * 0.8, seed: seed + i, droop: 0.9 }));
    g.fillStyle = tone(strength * (light ? 0.72 : 0.36), trunk);
    g.beginPath();
    for (let u = 0; u <= 1.001; u += 0.05) g.lineTo(at(u)[0] - w(u), at(u)[1]);
    for (let u = 1; u >= -0.001; u -= 0.05) g.lineTo(at(u)[0] + w(u), at(u)[1]);
    g.fill();
    g.strokeStyle = tone(strength * (light ? 0.96 : 0.2), trunk);
    g.lineWidth = 0.4;
    g.beginPath();
    for (let u = 0.04; u < 0.96; u += 2.6 / high) {
      const [X, Y] = at(u);
      g.moveTo(X - w(u), Y + 0.4);
      g.quadraticCurveTo(X, Y - 0.6, X + w(u), Y + 0.4);
    }
    g.stroke();
    g.fillStyle = tone(strength * (light ? 0.78 : 0.44), light ? [150, 146, 70] : [170, 168, 104]);
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.ellipse(crown[0] + (i - 2.5) * R * 0.045, crown[1] + R * (0.07 + (i % 2) * 0.05), R * 0.05, R * 0.062, 0, 0, TAU);
      g.fill();
    }
    spread.forEach((a, i) => i % 2 || frond(g, crown[0], crown[1], a + (q() - 0.5) * 0.2, R * (0.9 + q() * 0.2), { strength, seed: seed + 20 + i, droop: 0.85, sunny: i % 4 === 0 }));
  };
  const young = tone(light ? 0.86 : 0.74, light ? [226, 208, 112] : [232, 218, 138]);
  const youngDeep = tone(light ? 0.92 : 0.5, light ? [176, 164, 74] : [190, 182, 104]);
  /** Kuruthola: a tender palm leaf folded and cut into a fringe, hanging from 0. `long` is its length. */
  const festoon = (g: Pen, x: number, y: number, long: number, swing: number, size = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(swing);
    g.scale(size, size);
    g.strokeStyle = youngDeep;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, long);
    g.stroke();
    const rows = Math.max(1, Math.round((long - 14) / 9));
    for (let i = 0; i < rows; i++) {
      const Y = 8 + i * 9;
      const w = 7.4 - i * 0.35;
      for (const side of [-1, 1]) {
        g.fillStyle = side > 0 ? young : tone(light ? 0.74 : 0.62, light ? [214, 196, 98] : [214, 200, 122]);
        g.strokeStyle = youngDeep;
        g.lineWidth = 0.35;
        g.beginPath();
        g.moveTo(0, Y - 5);
        g.quadraticCurveTo(side * w * 0.9, Y - 4.6, side * w, Y + 4.4);
        g.quadraticCurveTo(side * w * 0.5, Y - 0.6, 0, Y);
        g.fill();
        g.stroke();
        for (let k = 1; k < 4; k++) {
          g.beginPath();
          g.moveTo(side * w * 0.24 * k, Y - 4.4 + k);
          g.quadraticCurveTo(side * w * (0.24 * k + 0.12), Y + k, side * w * (0.24 * k + 0.02), Y + 7 - k * 0.6);
          g.strokeStyle = young;
          g.lineWidth = 0.9;
          g.stroke();
        }
      }
    }
    // A ball woven of the same leaf at the end.
    const Y = 8 + rows * 9 + 2;
    g.fillStyle = young;
    g.beginPath();
    g.moveTo(0, Y - 6);
    g.lineTo(6, Y);
    g.lineTo(0, Y + 6);
    g.lineTo(-6, Y);
    g.fill();
    g.strokeStyle = youngDeep;
    g.lineWidth = 0.5;
    g.beginPath();
    for (const k of [-2, 0, 2]) {
      g.moveTo(-3 + k, Y - 3 - k);
      g.lineTo(3 + k, Y + 3 - k);
      g.moveTo(3 - k, Y - 3 - k);
      g.lineTo(-3 - k, Y + 3 - k);
    }
    g.stroke();
    g.strokeStyle = young;
    g.lineWidth = 0.9;
    g.beginPath();
    for (const k of [-1, 0, 1]) {
      g.moveTo(k * 0.6, Y + 5.6);
      g.quadraticCurveTo(k * 1.4, Y + 9, k * 2.8, Y + 12);
    }
    g.stroke();
    g.restore();
  };
  return { frond, palm, festoon };
}
