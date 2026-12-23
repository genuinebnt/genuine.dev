import { TAU, type Look, type Pen, type Rgb } from "./look";

/** A small bird perched on x, y, in the ink `k`. It dips its head now and then as `q` goes round. `ringed` gives it the white-eye's ring round its eye. */
export function songbird({ light, tone }: Look) {
  return (g: Pen, x: number, y: number, s: number, dir: number, k: Rgb, q: number, ringed = false) => {
    g.save();
    g.translate(x, y);
    g.scale(s * dir, s);
    const b = Math.sin(q) > 0.8 ? -1 : 0;
    g.fillStyle = tone(0.6, k);
    g.beginPath();
    g.moveTo(-5, -4);
    g.lineTo(-13, -1);
    g.lineTo(-12, -3.6);
    g.lineTo(-5, -7);
    g.fill();
    g.fillStyle = tone(0.8, k);
    g.beginPath();
    g.moveTo(-7, -4);
    g.bezierCurveTo(-6, -10, 0, -10, 1.6, -11 + b);
    g.bezierCurveTo(2.2, -15 + b, 8, -15 + b, 8, -10.6 + b);
    g.bezierCurveTo(8, -4, 3, -0.6, -1, -0.6);
    g.bezierCurveTo(-4, -0.6, -6.4, -2, -7, -4);
    g.fill();
    g.fillStyle = light ? "#fff4ee" : tone(0.9, [244, 226, 216]);
    g.beginPath();
    g.moveTo(7.6, -9 + b * 0.5);
    g.bezierCurveTo(7.6, -4, 3, -1, 0, -1);
    g.bezierCurveTo(3, -3, 4, -7, 7.6, -9 + b * 0.5);
    g.fill();
    g.strokeStyle = tone(0.5, k);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(1, -7.4);
    g.quadraticCurveTo(-3, -3.4, -7.4, -3.6);
    g.stroke();
    g.fillStyle = light ? "#d98a3c" : "#e8a45c";
    g.beginPath();
    g.moveTo(7.8, -11.6 + b);
    g.lineTo(10.8, -10.6 + b);
    g.lineTo(7.8, -9.8 + b);
    g.fill();
    if (ringed) {
      g.fillStyle = light ? "#ffffff" : "#eef0ea";
      g.beginPath();
      g.arc(5.6, -11.6 + b, 1.5, 0, TAU);
      g.fill();
    }
    g.fillStyle = "#2b2430";
    g.beginPath();
    g.arc(5.6, -11.6 + b, 0.7, 0, TAU);
    g.fill();
    g.strokeStyle = light ? "#a9713c" : "#c08a58";
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, -0.8);
    g.lineTo(0, 1.4);
    g.moveTo(2, -0.9);
    g.lineTo(2, 1.4);
    g.stroke();
    g.restore();
  };
}
