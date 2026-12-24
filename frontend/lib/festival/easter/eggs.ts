import { ownOf } from "../../themeOptions";
import { TAU, type Look, type Pen, type Rgb } from "../look";
import { easterInks, type Ink } from "./inks";

type Pattern = "folk" | "zig" | "dots" | "band" | "leaf";
/** How each egg is painted: its shell's colour first, then the three it is painted with. */
const EGGS: { pattern: Pattern; inks: Ink[] }[] = [
  { pattern: "folk", inks: ["c", "p", "y", "g"] },
  { pattern: "zig", inks: ["b", "c", "y", "c"] },
  { pattern: "band", inks: ["c", "l", "o", "g"] },
  { pattern: "dots", inks: ["p", "c", "y", "c"] },
  { pattern: "leaf", inks: ["y", "g", "c", "o"] },
  { pattern: "folk", inks: ["l", "c", "y", "c"] },
  { pattern: "zig", inks: ["g", "c", "p", "y"] },
  { pattern: "dots", inks: ["c", "b", "o", "b"] },
  { pattern: "band", inks: ["p", "c", "y", "l"] },
];

export function eggs(look: Look) {
  const { light, tone } = look;
  const INK = easterInks(look).eggPaints;
  const hasCanes = ownOf("easter", look).canes;

  /** A painted egg standing on x, y and `h` tall. The bands are bent round the shell. */
  const egg = (g: Pen, x: number, y: number, h: number, rot: number, design: number, painted = true) => {
    const { pattern, inks: C } = EGGS[design % EGGS.length];
    const w = h * 0.37,
      k = light ? 1 : 0.8;
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const shell = () => {
      g.beginPath();
      g.moveTo(0, 0);
      g.bezierCurveTo(w * 0.95, 0, w * 1.12, -h * 0.3, w * 0.98, -h * 0.46);
      g.bezierCurveTo(w * 0.84, -h * 0.78, w * 0.42, -h, 0, -h);
      g.bezierCurveTo(-w * 0.42, -h, -w * 0.84, -h * 0.78, -w * 0.98, -h * 0.46);
      g.bezierCurveTo(-w * 1.12, -h * 0.3, -w * 0.95, 0, 0, 0);
    };
    shell();
    g.fillStyle = painted ? tone(k, INK[C[0]]) : light ? "#fbf3e4" : tone(0.72, [240, 228, 206]);
    g.fill();
    g.save();
    shell();
    g.clip();
    const cv = (u: number) => -h * u,
      arc = (u: number, t: number, col: Ink) => {
        g.strokeStyle = tone(k, INK[col]);
        g.lineWidth = h * t;
        g.beginPath();
        g.moveTo(-w * 1.2, cv(u) - h * 0.03);
        g.quadraticCurveTo(0, cv(u) + h * 0.075, w * 1.2, cv(u) - h * 0.03);
        g.stroke();
      },
      yy = (u: number, X: number) => cv(u) + h * 0.0225 - (X / w) ** 2 * h * 0.036;
    const dots = (u: number, n: number, R: number, col: Ink) => {
        g.fillStyle = tone(k, INK[col]);
        for (let i = 0; i < n; i++) {
          const a = ((i + 0.5) / n) * 2 - 1,
            X = Math.sin(a * 1.5) * w;
          g.beginPath();
          g.ellipse(X, yy(u, X), h * R * Math.max(0.35, Math.cos(a * 1.4)), h * R, 0, 0, TAU);
          g.fill();
        }
      },
      zig = (u: number, amp: number, n: number, t: number, col: Ink) => {
        g.strokeStyle = tone(k, INK[col]);
        g.lineWidth = h * t;
        g.lineJoin = "miter";
        g.beginPath();
        for (let i = 0; i <= n * 2; i++) {
          const a = i / n - 1,
            X = Math.sin(a * 1.5) * w * 1.04;
          g.lineTo(X, yy(u, X) + (i % 2 ? -1 : 1) * h * amp);
        }
        g.stroke();
      },
      wavy = (u: number, col: Ink, t = 0.025) => {
        g.strokeStyle = tone(k, INK[col]);
        g.lineWidth = h * t;
        g.beginPath();
        for (let i = 0; i <= 40; i++) {
          const a = i / 20 - 1,
            X = Math.sin(a * 1.5) * w * 1.04;
          g.lineTo(X, yy(u, X) + Math.sin(i * 1.26) * h * 0.026);
        }
        g.stroke();
      },
      flower = (u: number, X: number, R: number, col: Ink, ctr: Ink) => {
        const Y = yy(u, X);
        g.fillStyle = tone(k, INK[col]);
        for (let i = 0; i < 6; i++) {
          const a = (i / 6) * TAU;
          g.beginPath();
          g.ellipse(X + Math.cos(a) * h * R * 0.62, Y + Math.sin(a) * h * R * 0.62, h * R * 0.44, h * R * 0.27, a, 0, TAU);
          g.fill();
        }
        g.fillStyle = tone(k, INK[ctr]);
        g.beginPath();
        g.arc(X, Y, h * R * 0.32, 0, TAU);
        g.fill();
      },
      sprig = (u: number, X: number, m: number, col: Ink) => {
        const Y = yy(u, X);
        g.strokeStyle = g.fillStyle = tone(k, INK[col]);
        g.lineWidth = h * 0.012;
        g.beginPath();
        g.moveTo(X, Y);
        g.quadraticCurveTo(X + m * h * 0.07, Y - h * 0.03, X + m * h * 0.13, Y);
        g.stroke();
        for (let i = 1; i < 4; i++) {
          g.beginPath();
          g.ellipse(X + m * h * 0.036 * i, Y - h * 0.034, h * 0.022, h * 0.01, m * -0.8, 0, TAU);
          g.fill();
          g.beginPath();
          g.ellipse(X + m * h * 0.036 * i, Y + h * 0.012, h * 0.022, h * 0.01, m * 0.8, 0, TAU);
          g.fill();
        }
      };
    const [A, B, D, E] = C;
    const paint: Record<Pattern, () => void> = {
      folk: () => {
        arc(0.84, 0.05, B);
        dots(0.75, 7, 0.017, D);
        arc(0.67, 0.022, B);
        flower(0.46, 0, 0.13, B, D);
        sprig(0.46, w * 0.36, 1, E);
        sprig(0.46, -w * 0.36, -1, E);
        arc(0.26, 0.022, B);
        zig(0.17, 0.03, 7, 0.02, D);
        arc(0.07, 0.06, B);
      },
      zig: () => {
        arc(0.8, 0.03, D);
        zig(0.66, 0.045, 6, 0.03, B);
        zig(0.54, 0.045, 6, 0.018, D);
        dots(0.42, 8, 0.018, E);
        zig(0.3, 0.045, 6, 0.018, D);
        zig(0.19, 0.045, 6, 0.03, B);
        arc(0.07, 0.03, D);
      },
      dots: () => {
        for (const [u, n] of [
          [0.88, 4],
          [0.74, 6],
          [0.6, 7],
          [0.46, 8],
          [0.32, 7],
          [0.18, 6],
          [0.05, 4],
        ])
          dots(u, n, u === 0.46 ? 0.03 : 0.024, u === 0.46 ? D : B);
      },
      band: () => {
        arc(0.76, 0.1, B);
        dots(0.76, 7, 0.018, A);
        wavy(0.6, D);
        arc(0.46, 0.12, E);
        flower(0.46, -w * 0.52, 0.055, A, D);
        flower(0.46, 0, 0.06, A, D);
        flower(0.46, w * 0.52, 0.055, A, D);
        wavy(0.31, D);
        arc(0.15, 0.1, B);
        dots(0.15, 7, 0.018, A);
      },
      leaf: () => {
        arc(0.82, 0.02, B);
        for (const m of [-1, 0, 1]) sprig(0.68, m * w * 0.55 - h * 0.05, 1, B);
        arc(0.56, 0.02, B);
        for (const m of [-0.62, 0, 0.62]) flower(0.42, m * w, 0.07, D, E);
        arc(0.28, 0.02, B);
        for (const m of [-1, 0, 1]) sprig(0.16, m * w * 0.55 - h * 0.05, 1, B);
      },
    };
    if (painted) paint[pattern]();

    // round shell: shade low on the right, light high on the left
    const G = g.createRadialGradient(-w * 0.4, -h * 0.68, h * 0.04, 0, -h * 0.42, h * 0.66);
    G.addColorStop(0, "rgba(255,255,255,.42)");
    G.addColorStop(0.35, "rgba(255,255,255,0)");
    G.addColorStop(0.7, light ? "rgba(80,60,90,.06)" : "rgba(6,8,20,.2)");
    G.addColorStop(1, light ? "rgba(80,60,90,.34)" : "rgba(6,8,20,.7)");
    g.fillStyle = G;
    g.fillRect(-w * 1.3, -h * 1.05, w * 2.6, h * 1.1);
    g.restore();
    if (light) {
      shell();
      g.strokeStyle = "rgba(90,70,90,.28)";
      g.lineWidth = 0.5;
      g.stroke();
    }
    g.restore();
  };

  /** A striped cane, `len` long under its crook, whose top left is at x, y. */
  const cane = (g: Pen, x: number, y: number, len: number, w: number, rot: number, m: number, col: Rgb) => {
    if (!hasCanes) return;
    const R = w * 1.45,
      P: [x: number, y: number, turn: number][] = [],
      n = Math.ceil((len + R * Math.PI + R * 0.9) * 1.5);
    const tot = len + R * Math.PI + R * 0.9;
    for (let i = 0; i <= n; i++) {
      const d = (i / n) * tot;
      if (d < len) P.push([R, len - d + R, 0]);
      else if (d < len + R * Math.PI) {
        const a = (d - len) / R;
        P.push([Math.cos(a) * R, R - Math.sin(a) * R, -a]);
      } else P.push([-R, R + d - len - R * Math.PI, -Math.PI]);
    }
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(m, 1);
    g.translate(0, -w / 2);
    g.lineCap = "round";
    g.lineJoin = "round";
    const line = (k: number) => {
      g.beginPath();
      P.forEach(([a, b]) => g.lineTo(a, b));
      g.lineWidth = k;
      g.stroke();
    };
    g.strokeStyle = light ? "rgba(116,84,110,.5)" : "rgba(4,6,10,.8)";
    line(w + 0.7);
    g.strokeStyle = light ? "#fffdfb" : tone(0.88, [244, 240, 238]);
    line(w);
    const nrm = ([, , a]: [number, number, number]) => [Math.cos(a), Math.sin(a)],
      k0 = Math.max(2, Math.round((w * 1.5 * n) / tot)),
      sk = Math.round(k0 * 0.42);
    g.fillStyle = light ? `rgb(${col})` : tone(0.82, col);
    for (let i = 0; i + k0 * 0.5 + sk <= n; i += k0) {
      const e = Math.min(n, i + Math.round(k0 * 0.46)),
        h = w / 2;
      g.beginPath();
      for (let j = i; j <= e; j++) {
        const p = P[j],
          q = nrm(p);
        g.lineTo(p[0] - q[0] * h, p[1] - q[1] * h);
      }
      for (let j = e; j >= i; j--) {
        const p = P[Math.min(n, j + sk)],
          q = nrm(p);
        g.lineTo(p[0] + q[0] * h, p[1] + q[1] * h);
      }
      g.fill();
    }
    g.strokeStyle = "rgba(255,255,255,.55)";
    g.lineWidth = w * 0.16;
    g.beginPath();
    P.forEach((p) => {
      const q = nrm(p);
      g.lineTo(p[0] - q[0] * w * 0.22, p[1] - q[1] * w * 0.22);
    });
    g.stroke();
    g.restore();
  };

  return { egg, cane };
}
