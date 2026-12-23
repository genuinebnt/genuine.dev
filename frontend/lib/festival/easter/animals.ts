import { TAU, glow, seeded, type Look, type Pen, type Rgb } from "../look";

export function animals({ light, tone }: Look) {
  const YEL = light ? [240, 196, 84] : [238, 200, 104];

  /** A rabbit sitting up. `t` moves its ears, its nose and its eyelids. */
  const rabbit = (g: Pen, x: number, y: number, S: number, t: number, m = 1) => {
    const q = (t / 6) * TAU,
      F = light ? tone(0.62, [150, 116, 92]) : tone(0.52, [196, 160, 132]),
      F2 = light ? tone(0.42, [176, 144, 118]) : tone(0.66, [214, 182, 154]),
      dk = light ? tone(0.8, [96, 70, 58]) : tone(0.24, [150, 120, 100]),
      W1 = light ? "#fff" : tone(0.86, [244, 238, 232]);
    g.save();
    g.translate(x, y);
    g.scale(S * m, S);
    g.lineCap = "round";
    const tw = t >= 0 ? Math.max(0, Math.sin(q * 1 + 0.4)) ** 12 * Math.sin(t * 26) * 0.14 : 0;
    // far ear
    const ear = (X: number, Y: number, a: number, col: string, inn: boolean) => {
      g.save();
      g.translate(X, Y);
      g.rotate(a);
      g.fillStyle = col;
      g.beginPath();
      g.moveTo(-2, 1);
      g.bezierCurveTo(-4.4, -7, -3.2, -15, 0, -18.6);
      g.bezierCurveTo(3.4, -14, 3.6, -6, 2, 1);
      g.fill();
      if (inn) {
        g.fillStyle = light ? tone(0.5, [224, 150, 150]) : tone(0.5, [214, 140, 136]);
        g.beginPath();
        g.moveTo(-0.6, -0.6);
        g.bezierCurveTo(-2, -7, -1.2, -12.6, 0.4, -15.4);
        g.bezierCurveTo(1.9, -12, 1.9, -6, 1, -0.6);
        g.fill();
      }
      g.restore();
    };
    g.fillStyle = W1;
    g.beginPath();
    g.arc(-13.6, -5.6, 3.9, 0, TAU);
    g.fill();
    ear(6.2, -31.4, -0.2 - tw * 0.4, dk, false);
    g.fillStyle = F;
    g.beginPath();
    g.moveTo(-12, 0);
    g.bezierCurveTo(-16.4, -9, -11, -19, -2, -22);
    g.bezierCurveTo(3, -24, 9, -22, 10, -15);
    g.bezierCurveTo(11, -9, 9.6, -4, 9.4, 0);
    g.closePath();
    g.fill();

    // chest, haunch, paws
    g.fillStyle = F2;
    g.beginPath();
    g.moveTo(10.2, -18);
    g.bezierCurveTo(12.4, -12, 9.8, -5, 7.6, -2);
    g.bezierCurveTo(5, -8, 5, -14, 7, -19);
    g.fill();
    g.strokeStyle = dk;
    g.globalAlpha = 0.6;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(-3.4, -0.8);
    g.bezierCurveTo(3, -3, 3, -12, -4, -13);
    g.bezierCurveTo(-8, -13, -10, -10, -10, -8);
    g.stroke();
    g.globalAlpha = 1;
    g.fillStyle = F2;
    g.beginPath();
    g.ellipse(1.4, -1.2, 6, 1.9, 0, 0, TAU);
    g.ellipse(9.4, -1.1, 3, 1.6, 0, 0, TAU);
    g.fill();

    // head
    g.fillStyle = F;
    g.beginPath();
    g.ellipse(9.6, -26, 7.4, 6.2, 0.22, 0, TAU);
    g.fill();
    ear(4.8, -30.6, -0.42 + tw, F, true);
    g.fillStyle = F2;
    g.beginPath();
    g.ellipse(14.2, -23.6, 3.2, 2.7, 0.2, 0, TAU);
    g.fill();
    const blink = t >= 0 && Math.abs((t % 6) - 3.4) < 0.1 ? 0.12 : 1;
    g.fillStyle = light ? "#2c2220" : "#120d0c";
    g.beginPath();
    g.ellipse(10.6, -27.3, 1.25, 1.5 * blink, 0, 0, TAU);
    g.fill();
    if (blink === 1) {
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(11, -27.9, 0.45, 0, TAU);
      g.fill();
    }
    g.fillStyle = light ? "#d98a90" : tone(0.8, [224, 140, 144]);
    g.beginPath();
    g.ellipse(16.7, -24.9, 1, 0.75 + (t >= 0 ? Math.sin(t * 16) * 0.12 : 0), 0, 0, TAU);
    g.fill();
    g.strokeStyle = dk;
    g.lineWidth = 0.35;
    g.globalAlpha = 0.7;
    g.beginPath();
    for (const d of [-1.4, 0.2, 1.8]) {
      g.moveTo(14.4, -23.6);
      g.quadraticCurveTo(18, -24 + d * 0.5, 21, -23.6 + d);
    }
    g.stroke();

    // short strokes of fur
    g.strokeStyle = dk;
    const e = seeded(9);
    g.lineWidth = 0.35;
    for (let i = 0; i < 52; i++) {
      const a = e() * TAU,
        d = Math.sqrt(e()),
        X = -2.4 + Math.cos(a) * d * 9,
        Y = -10.6 + Math.sin(a) * d * 9.4;
      g.globalAlpha = 0.16 + e() * 0.24;
      g.beginPath();
      g.moveTo(X, Y);
      g.lineTo(X - 1.7, Y + 1);
      g.stroke();
    }
    g.restore();
  };

  /** A chick, seen from the shoulders up. Its eyes are shut when `bl`. */
  const chick = (g: Pen, x: number, y: number, S: number, bl: boolean) => {
    g.save();
    g.translate(x, y);
    g.scale(S, S);
    const D = light ? tone(0.9, [206, 150, 48]) : tone(0.7, [214, 164, 72]);
    g.fillStyle = tone(light ? 1 : 0.9, YEL);
    g.strokeStyle = D;
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(-8, 8);
    g.bezierCurveTo(-9, 2, -6.6, -1, -5.6, -2.4);
    g.bezierCurveTo(-6.4, -9.6, 6.4, -9.6, 5.6, -2.4);
    g.bezierCurveTo(6.6, -1, 9, 2, 8, 8);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    for (const m of [-1, 0, 1]) {
      g.moveTo(m * 0.6, -7.6);
      g.quadraticCurveTo(m * 0.8, -9.4, m * 2, -10.4);
    }
    g.stroke();
    g.fillStyle = light ? "#3c2c20" : "#241a14";
    for (const m of [-1, 1]) {
      g.beginPath();
      g.ellipse(m * 2.5, -3.4, 0.75, bl ? 0.15 : 0.95, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = light ? "#e2823c" : "#e08a4a";
    g.beginPath();
    g.moveTo(-1.3, -2.2);
    g.lineTo(1.3, -2.2);
    g.lineTo(0, -0.2);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(232,130,110,.45)";
    for (const m of [-1, 1]) {
      g.beginPath();
      g.ellipse(m * 3.9, -1.5, 1.1, 0.7, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  };

  /** A butterfly; `f` is how far its wings are open. */
  const fly = (g: Pen, x: number, y: number, S: number, f: number, k: Rgb, a: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(S, S);
    for (const m of [-1, 1]) {
      g.fillStyle = tone(light ? 0.85 : 0.7, k);
      g.strokeStyle = tone(0.8, light ? [80, 70, 90] : [40, 36, 50]);
      g.lineWidth = 0.35;
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(m * 2 * f, -5.4, m * 6.6 * f, -6, m * 6 * f, -2.4);
      g.bezierCurveTo(m * 5.6 * f, -0.4, m * 2 * f, 0.2, 0, 0);
      g.bezierCurveTo(m * 2.4 * f, 0.4, m * 4.8 * f, 2, m * 3.4 * f, 3.8);
      g.bezierCurveTo(m * 2 * f, 4.8, m * 0.4 * f, 2.4, 0, 0);
      g.fill();
      g.stroke();
      g.fillStyle = "rgba(255,255,255,.8)";
      g.beginPath();
      g.arc(m * 4.4 * f, -3.2, 0.55, 0, TAU);
      g.fill();
    }
    g.strokeStyle = light ? "#4a4250" : tone(0.9);
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(0, -1.6);
    g.lineTo(0, 2.4);
    g.stroke();
    g.lineWidth = 0.3;
    g.beginPath();
    g.moveTo(0, -1.6);
    g.quadraticCurveTo(-0.6, -3.4, -1.6, -4);
    g.moveTo(0, -1.6);
    g.quadraticCurveTo(0.6, -3.4, 1.6, -4);
    g.stroke();
    g.restore();
  };
  /** A firefly, `a` alight. */
  const firefly = (g: Pen, x: number, y: number, a: number) => {
    glow(g, x, y, 7, [226, 240, 130], 0.5 * a);
    g.fillStyle = `rgba(244,250,190,${a})`;
    g.beginPath();
    g.arc(x, y, 0.95, 0, TAU);
    g.fill();
  };
  return { rabbit, chick, fly, firefly };
}
