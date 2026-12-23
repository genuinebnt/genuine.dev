import { TAU, type Look, type Pen, type Rand } from "./look";
import { snowInks } from "./snow";

/** The end of a twig, and the last point where its wood is thick enough to hang something over. */
export type Tip = { x: number; y: number; wood: number[] };

export const pineInk = (look: Look) => (look.light ? [24, 86, 62] : [112, 186, 150]);

/** Everything that is a fir: a bough close to the eye, its cones, and whole trees. */
export function firs(look: Look) {
  const { light, tone } = look;
  const { snow } = snowInks(look);
  const pine = pineInk(look);

  /** A spray of needles: dark ones beneath, fine lighter ones over them, a brown twig, snow on its upper side. Returns its side twigs' ends. */
  const bough = (g: Pen, rnd: Rand, x: number, y: number, a: number, len: number, A: number, scale = 1, dust = 1): Tip[] => {
    const tips: Tip[] = [],
      dark = [0.2, 0.26, 0.3].map((v) => tone(v * A, pine)),
      fine = [0.42, 0.52, 0.64].map((v) => tone(v * A, pine)),
      bark = tone(0.42 * A, light ? [96, 66, 44] : [176, 138, 108]),
      drops: number[][] = [];
    const spray = (x: number, y: number, a: number, len: number, main: boolean) => {
      const n = Math.max(8, Math.round(len / 1.7)),
        pts: number[][] = [];
      let px = x,
        py = y;
      for (let i = 0; i <= n; i++) {
        pts.push([px, py, a]);
        a += (main ? 0.0018 : 0.0024) * (Math.cos(a) > 0 ? 1 : -1) * (1 + i / n);
        px += (Math.cos(a) * len) / n;
        py += (Math.sin(a) * len) / n;
      }
      if (main) {
        let s = 1;
        const st = Math.max(5, Math.round(n * 0.056));
        for (let i = Math.round(n * 0.05); i < n * 0.94; i += st) {
          s = -s;
          const [qx, qy, qa] = pts[i],
            u = i / n;
          spray(qx, qy, qa + s * (0.66 - 0.14 * u), len * (0.36 * (1 - u) ** 0.8 + 0.075) * (0.85 + rnd() * 0.3), false);
        }
      }
      for (let pass = 0; pass < 2; pass++)
        for (let i = 0; i <= n; i++) {
          const [qx, qy, qa] = pts[i],
            u = i / n;
          for (const s of [-1, 1])
            for (let m = 0; m < 2; m++) {
              const l = (pass ? 8.4 : 9.8) * (1 - 0.36 * u) * (0.7 + rnd() * 0.5) * scale,
                b = qa + s * (0.42 + rnd() * 0.5);
              g.strokeStyle = (pass ? fine : dark)[(rnd() * 3) | 0];
              g.lineWidth = (pass ? 0.42 : 0.9) * scale;
              g.globalAlpha = pass ? 0.9 : 1;
              g.beginPath();
              g.moveTo(qx, qy);
              g.quadraticCurveTo(
                qx + Math.cos(b) * l * 0.6,
                qy + Math.sin(b) * l * 0.6,
                qx + Math.cos(b - s * 0.16) * l,
                qy + Math.sin(b - s * 0.16) * l,
              );
              g.stroke();
            }
        }
      g.globalAlpha = 1;
      g.strokeStyle = bark;
      g.lineWidth = (main ? 1.7 : 0.8) * scale;
      g.beginPath();
      pts.forEach((p) => g.lineTo(p[0], p[1]));
      g.stroke();
      if (!main) tips.push({ x: px, y: py, wood: pts[Math.round(n * 0.8)] });
      if (dust)
        for (let i = 2; i < n; i++) {
          const [qx, qy, qa] = pts[i];
          if (Math.sin(i * 0.33 + x) < 0.1 || rnd() < 0.25) continue;
          const up = Math.cos(qa) > 0 ? -1 : 1;
          drops.push([
            qx + Math.sin(qa) * -up * -1 * 1.6 + (rnd() - 0.5) * 3.4,
            qy - 1.8 + (rnd() - 0.5) * 2.4,
            0.7 + rnd() * (main ? 1.7 : 1.2),
          ]);
        }
    };
    spray(x, y, a, len, true);
    g.fillStyle = tone(light ? 1 : 0.88 * A, snow);
    for (const [X, Y, R] of drops) {
      g.globalAlpha = light ? 0.95 : 0.5 + rnd() * 0.35;
      g.beginPath();
      g.ellipse(X, Y, R * 1.35, R * 0.8, 0, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
    return tips;
  };

  /** One pine cone hanging from x, y. */
  const cone = (g: Pen, x: number, y: number, l: number, a: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    const k = light ? [122, 82, 54] : [186, 142, 108],
      n = 9;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1),
        w = l * 0.3 * Math.sin(0.5 + u * 2.35),
        Y = u * l,
        m = 3 + (i % 2);
      for (let j = 0; j < m; j++) {
        const X = ((j + 0.5) / m - 0.5) * 2 * w;
        g.fillStyle = tone(0.34 + 0.16 * (j / m) + (i % 2) * 0.05, k);
        g.strokeStyle = tone(0.72, k);
        g.lineWidth = 0.35;
        g.beginPath();
        g.moveTo(X - (w / m) * 1.2, Y - l * 0.05);
        g.quadraticCurveTo(X - w / m, Y + l * 0.1, X, Y + l * 0.13);
        g.quadraticCurveTo(X + w / m, Y + l * 0.1, X + (w / m) * 1.2, Y - l * 0.05);
        g.closePath();
        g.fill();
        g.stroke();
      }
    }
    g.restore();
  };

  /** A spruce standing on `base`: tiers of drooping branches with needles, and snow along their backs. `k` is how dark it is, 0 to 1. */
  const fir = (g: Pen, rnd: Rand, x: number, base: number, h: number, k: number, fine = true) => {
    const col = tone(k, pine),
      up = tone(Math.min(1, k * 1.75), pine),
      deep = tone(k * 0.62, pine),
      sn = tone(light ? 1 : Math.min(0.8, k * 1.9), snow),
      rows = Math.round(h / (fine ? 3.1 : 3.6));
    g.strokeStyle = tone(k * 0.9, light ? [90, 64, 44] : [150, 116, 92]);
    g.lineWidth = h * 0.022 + 0.8;
    g.beginPath();
    g.moveTo(x, base + 1);
    g.lineTo(x, base - h * 0.9);
    g.stroke();
    g.strokeStyle = col;
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(x, base - h * 0.9);
    g.lineTo(x, base - h);
    g.stroke();
    for (let i = 0; i < rows; i++) {
      const u = (i + 1) / rows,
        y = base - h + 2 + u * (h * 0.93 - 3),
        tier = 0.74 + 0.26 * ((u * 6.4) % 1),
        half = h * 0.285 * u ** 0.84 * tier;
      for (const s of [-1, 1]) {
        const l = half * (0.84 + rnd() * 0.28) + 1.4,
          ex = x + s * l,
          ey = y + l * (0.2 + rnd() * 0.1),
          cx0 = x + s * l * 0.5,
          cy0 = y + l * 0.02,
          m = Math.max(3, Math.round(l / (fine ? 1.25 : 1.9)));
        for (let j = 0; j <= m; j++) {
          const v = j / m,
            w = 1 - v,
            X = w * w * x + 2 * w * v * cx0 + v * v * ex,
            Y = w * w * y + 2 * w * v * cy0 + v * v * ey,
            d = (1.6 + h * 0.022) * (0.6 + rnd() * 0.8) * (1 - 0.35 * v);
          g.strokeStyle = rnd() < 0.22 ? up : rnd() < 0.45 ? deep : col;
          g.lineWidth = fine ? 0.7 : 0.9;
          g.beginPath();
          g.moveTo(X, Y);
          g.lineTo(X + s * d * 0.7, Y + d);
          g.stroke();
        }
        g.strokeStyle = col;
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(x, y);
        g.quadraticCurveTo(cx0, cy0, ex, ey);
        g.stroke();
        if (rnd() < 0.6 && l > 3) {
          g.fillStyle = sn;
          const v0 = 0.3 + rnd() * 0.35,
            n = (3 + rnd() * 4) | 0,
            z = 0.42 + h * 0.0058;
          for (let m = 0; m < n; m++) {
            const v = Math.min(1, v0 + m * 0.075),
              w = 1 - v;
            g.globalAlpha = (light ? 0.9 : 0.6) + rnd() * 0.1;
            g.beginPath();
            g.ellipse(
              w * w * x + 2 * w * v * cx0 + v * v * ex,
              w * w * y + 2 * w * v * cy0 + v * v * ey - 0.7 - rnd() * 0.5,
              z * (1 + rnd() * 0.7),
              z * (0.6 + rnd() * 0.3),
              s * 0.25,
              0,
              TAU,
            );
            g.fill();
          }
          g.globalAlpha = 1;
        }
      }
    }
  };

  return { bough, cone, fir };
}
