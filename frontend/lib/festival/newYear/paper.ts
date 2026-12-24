import { TAU, glow, type Look, type Pen, type Rand, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import { partyInks } from "./inks";

/** Everything cut from paper: confetti, curled and thrown ribbons, balloons, and a string of lamps and flags. */
export function partyPaper(look: Look) {
  const { light, tone, isLit } = look;
  const { gold, cream, paper, lamp } = partyInks(look);

  /** One piece of confetti; `turn` is how much of its face shows. */
  const bit = (g: Pen, x: number, y: number, q: Rand, a = 0, turn = 1) => {
    const k = paper[(q() * 5) | 0],
      z = q(),
      s = 1.5 + q() * 1.5;
    g.save();
    g.translate(x, y);
    g.rotate((q() - 0.5) * 1.2 + a);
    g.scale(1, Math.max(0.28, Math.abs(turn)));
    g.fillStyle = tone(light ? 0.85 : 0.8, k);
    if (light && k === cream) {
      g.fillStyle = tone(0.9, [214, 196, 164]);
    }
    if (z < 0.55) g.fillRect(-s, -s * 0.55, s * 2, s * 1.1);
    else if (z < 0.8) {
      g.beginPath();
      g.arc(0, 0, s * 0.8, 0, TAU);
      g.fill();
    } else {
      g.beginPath();
      g.moveTo(-s, s * 0.7);
      g.lineTo(0, -s);
      g.lineTo(s, s * 0.7);
      g.fill();
    }
    g.restore();
  };

  /** A curl of paper ribbon lying on something. */
  const curl = (g: Pen, x: number, y: number, k: Rgb, n = 4, w = 6, h = 4.6) => {
    g.save();
    g.translate(x, y);
    g.lineCap = "round";
    for (let i = 0; i < n; i++) {
      const X = i * w;
      g.strokeStyle = tone(light ? 0.5 : 0.44, k);
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(X + w * 0.5, -h);
      g.bezierCurveTo(X + w * 0.98, -h, X + w * 1.1, -0.8, X + w * 0.62, -0.8);
      g.stroke();
      g.strokeStyle = tone(light ? 0.9 : 0.84, k);
      g.beginPath();
      g.moveTo(X - 0.2 + w * 0.62 - w, -0.8);
      g.bezierCurveTo(X + w * 0.06, -0.8, X + w * 0.1, -h, X + w * 0.5, -h);
      g.stroke();
    }
    g.restore();
  };

  /** A ribbon thrown over an edge: it hangs in loose waves and turns over on itself. */
  const ribbon = (g: Pen, x: number, y: number, len: number, k: Rgb) => {
    g.save();
    g.translate(x, y);
    const n = 5,
      s = len / n;
    for (let i = 0; i < n; i++) {
      const m = i % 2 ? -1 : 1,
        A = 3.8 * (1 - i * 0.07);
      g.fillStyle = tone(light ? (m > 0 ? 0.88 : 0.56) : m > 0 ? 0.82 : 0.5, k);
      g.beginPath();
      g.moveTo(-1.2 - m * A * (i ? 1 : 0.2), i * s);
      g.bezierCurveTo(-1.2 - m * A, i * s + s * 0.5, -1.2 + m * A, i * s + s * 0.4, -1.2 + m * A, i * s + s);
      g.lineTo(1.9 + m * A, i * s + s);
      g.bezierCurveTo(1.9 + m * A, i * s + s * 0.4, 1.9 - m * A, i * s + s * 0.5, 1.9 - m * A * (i ? 1 : 0.2), i * s);
      g.closePath();
      g.fill();
    }
    g.restore();
  };

  /** A balloon on its string. */
  const balloon = (g: Pen, x: number, y: number, s: number, k: Rgb, sw: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(sw);
    g.scale(s, s);
    g.strokeStyle = tone(0.4);
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(0, 11);
    g.bezierCurveTo(3, 18, -3, 24, 1, 32);
    g.stroke();
    g.fillStyle = tone(0.78, k);
    g.beginPath();
    g.moveTo(0, 10);
    g.bezierCurveTo(-11, 3, -9.5, -11, 0, -11);
    g.bezierCurveTo(9.5, -11, 11, 3, 0, 10);
    g.fill();
    g.beginPath();
    g.moveTo(-1.6, 11.6);
    g.lineTo(0, 9.4);
    g.lineTo(1.6, 11.6);
    g.fill();
    g.fillStyle = tone(0.98, k);
    g.globalAlpha = 0.4;
    g.beginPath();
    g.moveTo(1, 9.4);
    g.bezierCurveTo(9.4, 2, 8.4, -9, 2.4, -10.6);
    g.bezierCurveTo(12, -9, 10.6, 3.4, 1, 9.4);
    g.fill();
    g.globalAlpha = 0.8;
    g.strokeStyle = "#fff";
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(-0.6, -2.4, 5.6, 3.3, 4.2);
    g.stroke();
    g.restore();
  };

  /** Round lamps with small paper flags between, hung from two points. */
  const string = (g: Pen, x0: number, y0: number, x1: number, y1: number, sag: number, n: number, t: number) => {
    const f = (u: number): [number, number] => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + 4 * sag * u * (1 - u)];
    g.strokeStyle = tone(0.5);
    g.lineWidth = 0.8;
    g.beginPath();
    for (let i = 0; i <= 30; i++) g.lineTo(...f(i / 30));
    g.stroke();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n,
        [x, y] = f(u),
        sw = Math.sin((t * TAU) / 6 + i) * 0.07;
      g.save();
      g.translate(x, y);
      g.rotate(sw);
      if (i % 2) {
        const k = paper[(i >> 1) % 3];
        g.fillStyle = tone(light ? 0.84 : 0.6, k);
        g.beginPath();
        g.moveTo(-4.4, -0.4);
        g.lineTo(4.4, -0.4);
        g.lineTo(0, 9);
        g.fill();
        g.fillStyle = tone(light ? 0.55 : 0.36, k);
        g.beginPath();
        g.moveTo(1.4, -0.4);
        g.lineTo(4.4, -0.4);
        g.lineTo(0, 9);
        g.fill();
      } else {
        g.fillStyle = tone(0.6);
        g.fillRect(-1.2, -0.6, 2.4, 2.4);
        const on = isLit(x0 + i);
        if (on) {
          const a = 0.42 + 0.06 * Math.sin((t * TAU) / 2 + i * 2);
          glow(g, 0, 4.8, 14, light ? EVENING_LAMP : lamp, a);
        }
        g.fillStyle = on ? "#ffe3a6" : light ? "#fbeecb" : tone(0.5, lamp);
        g.strokeStyle = light ? tone(0.6, gold) : "transparent";
        g.lineWidth = 0.6;
        g.beginPath();
        g.arc(0, 4.8, 3, 0, TAU);
        g.fill();
        g.stroke();
      }
      g.restore();
    }
  };

  return { bit, curl, ribbon, balloon, string };
}
