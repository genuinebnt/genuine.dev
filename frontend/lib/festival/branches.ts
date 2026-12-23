import { TAU, type Look, type Pen, type Rand } from "./look";

export type Pt = [number, number];
/** Where a twig ends, and the way it points. */
export type Tip = [x: number, y: number, angle: number];

/** Bare wood: limbs, the twigs off them, and single leaves. */
export function branches(look: Look) {
  const { light, tone, ground } = look;

  /** A smooth limb through the points `P`, `w0` thick at its foot and `w1` at its end, with bark once it is thick enough to show any. Returns its middle line. */
  const limb = (g: Pen, P: Pt[], w0: number, w1: number, col: string, rnd: Rand): Pt[] => {
    const S: Pt[] = [];
    for (let i = 0; i < P.length - 1; i++) {
      const p0 = P[i - 1] || P[i],
        p1 = P[i],
        p2 = P[i + 1],
        p3 = P[i + 2] || p2;
      for (let k = 0; k < 14; k++) {
        const t = k / 14,
          t2 = t * t,
          t3 = t2 * t;
        S.push([
          0.5 *
            (2 * p1[0] +
              (p2[0] - p0[0]) * t +
              (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
              (3 * p1[0] - p0[0] - 3 * p2[0] + p3[0]) * t3),
          0.5 *
            (2 * p1[1] +
              (p2[1] - p0[1]) * t +
              (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
              (3 * p1[1] - p0[1] - 3 * p2[1] + p3[1]) * t3),
        ]);
      }
    }
    S.push(P[P.length - 1]);
    const n = S.length,
      L: Pt[] = [],
      R: Pt[] = [];
    S.forEach(([x, y], i) => {
      const a = S[Math.max(0, i - 1)],
        b = S[Math.min(n - 1, i + 1)],
        q = Math.atan2(b[1] - a[1], b[0] - a[0]),
        u = i / (n - 1),
        w = ((w0 + (w1 - w0) * u ** 0.8) * (1 + 0.1 * Math.sin(i * 0.9 + w0) + 0.06 * Math.sin(i * 2.3))) / 2;
      L.push([x - Math.sin(q) * w, y + Math.cos(q) * w]);
      R.unshift([x + Math.sin(q) * w, y - Math.cos(q) * w]);
    });
    g.fillStyle = col;
    g.beginPath();
    [...L, ...R].forEach((p) => g.lineTo(...p));
    g.fill();
    if (w0 > 4) {
      const lit = tone(light ? 0.12 : 0.5),
        dk = light ? tone(0.5) : tone(0.1);
      g.save();
      g.clip();
      for (let k = 0; k < w0 * 4; k++) {
        let i = Math.floor(rnd() * n * 0.94);
        const o = (rnd() - 0.5) * 0.9;
        const len = 5 + rnd() * 16;
        g.strokeStyle = rnd() < 0.42 ? lit : dk;
        g.globalAlpha = 0.16 + rnd() * 0.3;
        g.lineWidth = 0.35 + rnd() * 0.5;
        g.beginPath();
        for (let q = 0; q < len && i < n; q++, i++) {
          const a = S[i],
            b = S[Math.min(n - 1, i + 1)],
            h = Math.atan2(b[1] - a[1], b[0] - a[0]),
            w = (w0 + (w1 - w0) * (i / n) ** 0.8) * o;
          const X = a[0] - Math.sin(h) * w + Math.sin(i * 1.7) * 0.2,
            Y = a[1] + Math.cos(h) * w;
          g.lineTo(X, Y);
        }
        g.stroke();
      }
      g.globalAlpha = light ? 0.35 : 0.55;
      g.strokeStyle = lit;
      g.lineWidth = 0.9;
      g.beginPath();
      R.forEach((p) => g.lineTo(...p));
      g.stroke();
      if (w0 > 12)
        for (const u of [0.3, 0.52]) {
          const p = S[Math.round(n * u)];
          g.globalAlpha = 0.55;
          g.strokeStyle = dk;
          for (let k = 1; k < 4; k++) {
            g.lineWidth = 0.6;
            g.beginPath();
            g.ellipse(p[0], p[1], k * 1.5, k * 0.95, 0.4, 0, TAU);
            g.stroke();
          }
        }
      g.restore();
      g.globalAlpha = 1;
    }
    return S;
  };

  /** Twigs off a limb's middle line: long, few, each forking once or twice. Returns where the last ones end. */
  const twigs = (g: Pen, S: Pt[], rnd: Rand, col: string, step: number, len: number, w: number, from = 0.18, depth = 2): Tip[] => {
    const tips: Tip[] = [];
    let s = rnd() < 0.5 ? 1 : -1;
    for (let i = Math.round(S.length * from); i < S.length; i += Math.round(step * (0.7 + rnd() * 0.7))) {
      s = -s;
      const [x, y] = S[i],
        b = S[Math.min(S.length - 1, i + 2)],
        q = Math.atan2(b[1] - S[Math.max(0, i - 2)][1], b[0] - S[Math.max(0, i - 2)][0]),
        u = i / S.length;
      let a = q + s * (0.5 + rnd() * 0.5),
        px = x,
        py = y;
      const l = len * (1 - u * 0.45) * (0.6 + rnd() * 0.7),
        P: Pt[] = [[x, y]];
      for (let k = 1; k <= 4; k++) {
        a += (rnd() - 0.5) * 0.5 - s * 0.06;
        px += (Math.cos(a) * l) / 4;
        py += (Math.sin(a) * l) / 4;
        P.push([px, py]);
      }
      const T = limb(g, P, w * (1 - u * 0.4), 0.5, col, rnd);
      if (depth === 1) tips.push([px, py, a]);
      if (depth > 1) tips.push(...twigs(g, T, rnd, col, 17, len * 0.5, w * 0.5, 0.3, depth - 1));
    }
    return tips;
  };

  /** One small oak-like leaf, `l` long, pointing along `a`. */
  const leaf = (g: Pen, x: number, y: number, a: number, l: number, k: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = g.strokeStyle = k;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(-l * 0.4, 0);
    g.lineTo(l, 0);
    g.stroke();
    g.beginPath();
    g.moveTo(0, 0);
    g.quadraticCurveTo(l * 0.2, -l * 0.42, l * 0.42, -l * 0.3);
    g.quadraticCurveTo(l * 0.62, -l * 0.34, l, 0);
    g.quadraticCurveTo(l * 0.66, l * 0.2, l * 0.5, l * 0.34);
    g.quadraticCurveTo(l * 0.2, l * 0.36, 0, 0);
    g.fill();
    g.strokeStyle = ground;
    g.globalAlpha = 0.4;
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l * 0.9, 0);
    g.moveTo(l * 0.35, 0);
    g.lineTo(l * 0.5, -l * 0.2);
    g.moveTo(l * 0.35, 0);
    g.lineTo(l * 0.52, l * 0.2);
    g.stroke();
    g.restore();
  };

  return { limb, twigs, leaf };
}
