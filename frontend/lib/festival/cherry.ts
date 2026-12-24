import { TAU, seeded, type Look, type Pen } from "./look";

/** Cherry blossom, for spring and Easter. */
export function cherry(look: Look) {
  const { light, tone } = look;
  const PK = light
    ? { a: [252, 214, 226], b: [240, 168, 192], d: [206, 104, 140] }
    : { a: [250, 214, 226], b: [222, 150, 176], d: [190, 96, 130] };
  const BARK = light ? [112, 84, 76] : [156, 126, 120];

  /** Five notched petals, darker towards the heart, with fine stamens. `sq` flattens it when it is seen from the side; `k` is how strong it stands out. */
  const blossom = (g: Pen, x: number, y: number, R: number, rot = 0, sq = 1, k = 1, tilt = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.scale(1, sq);
    g.rotate(rot);
    const G = g.createRadialGradient(0, 0, 0, 0, 0, R);
    G.addColorStop(0, tone(k * (light ? 1 : 0.86), PK.b));
    G.addColorStop(0.45, tone(k * (light ? 1 : 0.88), PK.a));
    G.addColorStop(1, tone(k * (light ? 0.92 : 0.94), PK.a));
    for (let i = 0; i < 5; i++) {
      g.rotate(TAU / 5);
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(-R * 0.5, -R * 0.3, -R * 0.52, -R * 0.94, -R * 0.13, -R);
      g.lineTo(0, -R * 0.84);
      g.lineTo(R * 0.13, -R);
      g.bezierCurveTo(R * 0.52, -R * 0.94, R * 0.5, -R * 0.3, 0, 0);
      g.fillStyle = G;
      g.fill();
      if (R > 2.6) {
        g.strokeStyle = tone(k * (light ? 0.62 : 0.5), PK.d);
        g.lineWidth = Math.max(0.22, R * 0.05);
        g.globalAlpha = light ? 0.8 : 0.6;
        g.stroke();
        g.globalAlpha = 1;
      }
    }
    if (R > 2.2) {
      g.strokeStyle = tone(k * 0.85, PK.d);
      g.lineWidth = Math.max(0.18, R * 0.04);
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + 0.2,
          l = R * (0.3 + (i % 3) * 0.08);
        g.moveTo(0, 0);
        g.lineTo(Math.cos(a) * l, Math.sin(a) * l);
      }
      g.stroke();
      if (R > 3.4) {
        g.fillStyle = light ? "#d69a3c" : tone(0.92, [250, 214, 130]);
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * TAU + 0.2,
            l = R * (0.3 + (i % 3) * 0.08);
          g.beginPath();
          g.arc(Math.cos(a) * l, Math.sin(a) * l, R * 0.05, 0, TAU);
          g.fill();
        }
      }
    } else {
      g.fillStyle = tone(k * 0.8, PK.d);
      g.beginPath();
      g.arc(0, 0, R * 0.18, 0, TAU);
      g.fill();
    }
    g.restore();
  };

  const bud = (g: Pen, x: number, y: number, R: number, a: number, k = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(a + Math.PI / 2);
    g.fillStyle = tone(k * 0.95, PK.b);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-R * 0.8, -R * 0.4, -R * 0.5, -R * 1.5, 0, -R * 1.7);
    g.bezierCurveTo(R * 0.5, -R * 1.5, R * 0.8, -R * 0.4, 0, 0);
    g.fill();
    g.fillStyle = tone(k * 0.75, light ? [128, 84, 72] : [150, 104, 90]);
    g.beginPath();
    g.moveTo(-R * 0.32, -R * 0.5);
    g.quadraticCurveTo(0, -R * 0.7, R * 0.32, -R * 0.5);
    g.lineTo(R * 0.1, R * 0.3);
    g.lineTo(-R * 0.1, R * 0.3);
    g.fill();
    g.restore();
  };

  /** One loose petal. `turn` is how much of its face shows, and below 0 it is the back. */
  const petal = (g: Pen, x: number, y: number, a: number, l: number, turn = 1, k = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(1, Math.max(0.22, Math.abs(turn)));
    g.fillStyle = tone(k * (light ? 1 : 0.88), turn < 0 ? PK.b : PK.a);
    g.strokeStyle = tone(k * (light ? 0.6 : 0.4), PK.d);
    g.lineWidth = 0.35;
    g.beginPath();
    g.moveTo(-l * 0.5, 0);
    g.bezierCurveTo(-l * 0.2, -l * 0.5, l * 0.34, -l * 0.46, l * 0.5, -l * 0.12);
    g.lineTo(l * 0.38, 0);
    g.lineTo(l * 0.5, l * 0.12);
    g.bezierCurveTo(l * 0.34, l * 0.46, -l * 0.2, l * 0.5, -l * 0.5, 0);
    g.fill();
    if (light) g.stroke();
    g.restore();
  };
  /** A flowering twig from x, y along `a`: side shoots, flowers in twos and threes, buds at the ends. `den` is how thickly it flowers, and `under` a line that no flower reaches over. */
  const twig = (g: Pen, x: number, y: number, a: number, l: number, seed: number, { R = 4.4, w = 1.6, den = 1, bend = 0, under = -Infinity } = {}) => {
    const q = seeded(seed),
      P: [x: number, y: number, angle: number][] = [];
    let px = x,
      py = y,
      b = a;
    for (let i = 0; i <= 20; i++) {
      P.push([px, py, b]);
      b += (q() - 0.5) * 0.16 + bend;
      px += (Math.cos(b) * l) / 20;
      py += (Math.sin(b) * l) / 20;
    }
    g.lineCap = "round";
    for (let i = 1; i < P.length; i++) {
      g.strokeStyle = tone(light ? 0.72 : 0.5, BARK);
      g.lineWidth = w * (1 - i / 26);
      g.beginPath();
      g.moveTo(P[i - 1][0], P[i - 1][1]);
      g.lineTo(P[i][0], P[i][1]);
      g.stroke();
    }
    const fl: [number, number][] = [];
    for (let i = 4, s = 1; i < 20; i += 3, s = -s) {
      const [X, Y, A] = P[i],
        z = A + s * (0.6 + q() * 0.5),
        L = l * 0.13 * (1.3 - i / 26) + 2,
        ex = X + Math.cos(z) * L,
        ey = Y + Math.sin(z) * L;
      g.lineWidth = w * 0.45;
      g.strokeStyle = tone(light ? 0.66 : 0.46, BARK);
      g.beginPath();
      g.moveTo(X, Y);
      g.lineTo(ex, ey);
      g.stroke();
      if (q() < 0.34) bud(g, ex, ey, R * 0.5, z);
      else fl.push([ex, ey]);
      if (q() < 0.5 * den) fl.push([X + (q() - 0.5) * 3, Y + (q() - 0.5) * 3]);
      if (den > 1)
        for (let k = 0; k < 3; k++) {
          const u = 0.35 + q() * 0.75;
          fl.push([X + (ex - X) * u + (q() - 0.5) * R * 1.7, Y + (ey - Y) * u + (q() - 0.5) * R * 1.7]);
        }
    }
    for (const [X, Y] of fl) blossom(g, X, Math.max(Y, under + R * 1.3), R * (0.8 + q() * 0.4), q() * 6, 0.82 + q() * 0.18, 1, (q() - 0.5) * 0.8);
    const e = P[20];
    bud(g, e[0], e[1], R * 0.5, e[2]);
  };

  return { blossom, bud, petal, twig, pinks: PK, bark: BARK };
}
