import { ownOf } from "../../themeOptions";
import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";
import { EVENING_LAMP } from "../twilight";
import { nightInks } from "./inks";

/** What stands on the hill. */
export function standing(look: Look) {
  const isManned = ownOf("night_sky", look).camp;
  const { light, tone, isLit } = look;
  const { lamp: LAMP } = nightInks(look);

  /** Pines from `x0` to `x1` along the ground line `y`. */
  const pines = (g: Pen, seed: number, x0: number, x1: number, y: (x: number) => number, h0: number, h1: number, k: number) => {
    const q = seeded(seed);
    for (let x = x0; x < x1; x += 4 + q() * 8) {
      const h = h0 + q() * (h1 - h0),
        w = h * 0.2,
        Y = y(x) + 2;
      g.fillStyle = tone(k * (0.86 + q() * 0.3), light ? [84, 104, 140] : [140, 160, 200]);
      g.beginPath();
      g.moveTo(x, Y - h);
      for (let i = 1; i <= 5; i++) {
        const u = i / 5;
        g.lineTo(x + w * u * (1 + q() * 0.24), Y - h * (1 - u) + 1.4);
        g.lineTo(x + w * u * 0.55, Y - h * (1 - u));
      }
      g.lineTo(x - w * 0.55, Y);
      for (let i = 5; i > 0; i--) {
        const u = i / 5;
        g.lineTo(x - w * u * (1 + q() * 0.24), Y - h * (1 - u) + 1.4);
        g.lineTo(x - w * (u - 0.2) * 0.55, Y - h * (1 - u + 0.2) + 1);
      }
      g.fill();
    }
  };

  /** An observatory: a drum, and a ribbed dome with its shutter open. */
  const observatory = (g: Pen, x: number, y: number, s: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const st = light ? [120, 130, 156] : [150, 166, 204],
      A = tone(light ? 0.2 : 0.3, st),
      B = tone(light ? 0.4 : 0.44, st),
      D = tone(light ? 0.6 : 0.2, st);
    g.fillStyle = A;
    g.fillRect(-19, -17, 38, 19);
    g.fillStyle = tone(light ? 0.3 : 0.22, st);
    g.fillRect(5, -17, 14, 19);
    g.fillStyle = B;
    g.fillRect(-21, -19.6, 42, 3);
    g.fillStyle = light ? tone(0.1, st) : tone(0.44, st);
    g.beginPath();
    g.arc(0, -19.6, 18.4, Math.PI, TAU);
    g.fill();
    g.save();
    g.clip();
    g.fillStyle = light ? tone(0.26, st) : tone(0.32, st);
    g.beginPath();
    g.ellipse(13, -19.6, 12, 24, 0, 0, TAU);
    g.fill();
    g.strokeStyle = B;
    g.lineWidth = 0.6;
    for (const w of [17, 12, 6]) {
      g.beginPath();
      g.ellipse(0, -19.6, w, 18.4, 0, Math.PI, TAU);
      g.stroke();
    }
    // the slit: the dome is the first to have its lamp on
    const isOpen = isLit(0);
    g.fillStyle = isOpen ? (light ? "#ffcf60" : `rgba(${LAMP},.92)`) : tone(light ? 0.78 : 0.14, st);
    g.beginPath();
    g.moveTo(-9.6, -22);
    g.quadraticCurveTo(-8, -33, -2.6, -39);
    g.lineTo(1.4, -39);
    g.quadraticCurveTo(-4, -32, -5, -22);
    g.fill();
    g.restore();
    g.strokeStyle = D;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(-6.2, -25);
    g.lineTo(-10.6, -33.6);
    g.stroke();
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-9, -30.6);
    g.lineTo(-10.8, -34.2);
    g.stroke();
    for (const X of [-13, -4]) {
      const on = isLit(X);
      if (on && light) glow(g, X + 2, -9, 8, EVENING_LAMP, 0.5);
      g.fillStyle = on ? (light ? "#ffcf60" : `rgba(${LAMP},.95)`) : tone(light ? 0.5 : 0.16, st);
      g.beginPath();
      g.roundRect(X, -12, 4, 6, 0.8);
      g.fill();
    }
    g.fillStyle = light ? tone(0.66, st) : tone(0.12, st);
    g.beginPath();
    g.roundRect(8, -10, 6, 12, [3, 3, 0, 0]);
    g.fill();
    if (isOpen) glow(g, -8, -32, 26, light ? EVENING_LAMP : LAMP, 0.3);
    g.restore();
  };

  /** Someone at a telescope, in a coat of colour `k`. */
  const watcher = (g: Pen, x: number, y: number, s: number, k: Rgb) => {
    if (!isManned) return;
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const d = tone(light ? 0.72 : 0.62, light ? [56, 66, 100] : [150, 170, 214]);
    g.strokeStyle = d;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(-7, -10);
    g.lineTo(-11, 0);
    g.moveTo(-7, -10);
    g.lineTo(-7, 0);
    g.moveTo(-7, -10);
    g.lineTo(-3.4, 0);
    g.stroke();
    g.lineCap = "butt";
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(-3.4, -8.8);
    g.lineTo(-13.6, -16);
    g.stroke();
    g.lineWidth = 3.6;
    g.beginPath();
    g.moveTo(-11.4, -14.4);
    g.lineTo(-14.6, -16.7);
    g.stroke();
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-3.8, -9);
    g.lineTo(-1.4, -7.4);
    g.stroke();
    g.lineCap = "round";
    g.strokeStyle = d;
    g.lineWidth = 1.7;
    g.beginPath();
    g.moveTo(3.6, -6);
    g.lineTo(3, 0);
    g.moveTo(4.8, -6);
    g.lineTo(5.6, 0);
    g.stroke();
    g.fillStyle = tone(0.8, k);
    g.beginPath();
    g.moveTo(1.6, -5.2);
    g.quadraticCurveTo(1, -10, 1.8, -12);
    g.lineTo(5, -12.4);
    g.quadraticCurveTo(7, -9, 6.6, -5.2);
    g.fill();
    g.strokeStyle = tone(0.8, k);
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(2.4, -10.6);
    g.lineTo(-1.4, -8.2);
    g.stroke();
    g.fillStyle = tone(light ? 0.42 : 0.8, [214, 168, 140]);
    g.beginPath();
    g.arc(1.8, -14, 2, 0, TAU);
    g.fill();
    g.fillStyle = tone(0.86, k);
    g.beginPath();
    g.arc(2.2, -14.6, 2.2, Math.PI * 0.95, TAU);
    g.fill();
    g.beginPath();
    g.arc(2.4, -17.2, 0.9, 0, TAU);
    g.fill();
    g.restore();
  };

  return { pines, observatory, watcher };
}
