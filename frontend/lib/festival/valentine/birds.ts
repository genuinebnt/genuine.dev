import { TAU, type Look, type Pen, type Rgb } from "../look";

export function birds({ light, tone }: Look) {
  /** A swan on the water, facing right when `dir` is 1. `t` sways its neck. */
  const swan = (g: Pen, x: number, y: number, s: number, dir: number, t: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s * dir, s);
    const w = light ? "#fffefd" : tone(0.88, [240, 236, 240]),
      sh = light ? tone(0.24, [140, 128, 150]) : tone(0.56, [190, 180, 204]),
      ln = light ? tone(0.42, [120, 104, 130]) : tone(0.4, [150, 140, 170]);
    g.fillStyle = w;
    g.strokeStyle = ln;
    g.lineWidth = 0.6;
    const n = Math.sin(t) * 0.7;
    g.beginPath();
    g.moveTo(9, -2);
    g.bezierCurveTo(19, -7, 4.6, -18, 7 + n, -26);
    g.bezierCurveTo(8.6 + n, -32.6, 17 + n, -32.4, 17.6 + n, -27);
    g.bezierCurveTo(17.6 + n, -25, 14.6 + n, -24.6, 14 + n, -26.4);
    g.bezierCurveTo(13 + n, -28.8, 10.6 + n, -28, 10.4 + n, -24);
    g.bezierCurveTo(10.4, -18, 21, -9, 14, 0);
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(-25, -11);
    g.bezierCurveTo(-18, -9, -15, -15, -5, -14.6);
    g.bezierCurveTo(6, -14, 15.4, -9, 15, -2.4);
    g.bezierCurveTo(14, 2.4, -14, 3, -19, -1);
    g.bezierCurveTo(-23, -4, -24, -8, -25, -11);
    g.fill();
    g.stroke();
    g.strokeStyle = sh;
    g.lineWidth = 0.8;
    g.beginPath();
    g.moveTo(8, -8.6);
    g.bezierCurveTo(2, -2.6, -10, -1.6, -21, -7.6);
    g.moveTo(4, -10.6);
    g.bezierCurveTo(-2, -5.4, -10, -5, -18, -9.4);
    g.moveTo(-1, -12);
    g.bezierCurveTo(-5, -9, -9, -9, -13, -11.6);
    g.stroke();
    for (let i = 0; i < 6; i++) {
      g.beginPath();
      g.moveTo(-20 + i * 4, -5.6 + i * 0.4);
      g.quadraticCurveTo(-18 + i * 4, -3.6 + i * 0.2, -15.6 + i * 4, -3.8 + i * 0.2);
      g.stroke();
    }
    g.fillStyle = light ? "#e08a4a" : tone(0.86, [232, 150, 90]);
    g.beginPath();
    g.moveTo(16.8 + n, -28.4);
    g.quadraticCurveTo(20 + n, -27.6, 22.4 + n, -24.4);
    g.quadraticCurveTo(19 + n, -24.6, 16.6 + n, -25.6);
    g.fill();
    g.fillStyle = "#2b2430";
    g.beginPath();
    g.moveTo(16 + n, -29);
    g.quadraticCurveTo(18.4 + n, -28.8, 17.4 + n, -26);
    g.lineTo(16 + n, -26.6);
    g.fill();
    g.beginPath();
    g.arc(14.6 + n, -28.8, 0.75, 0, TAU);
    g.fill();
    g.restore();
  };

  /** A small bird perched on x, y. It dips its head now and then as `q` goes round. */
  const bird = (g: Pen, x: number, y: number, s: number, dir: number, k: Rgb, q: number) => {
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

  return { swan, bird };
}
