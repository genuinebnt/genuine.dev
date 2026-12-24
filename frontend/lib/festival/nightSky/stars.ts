import { ownOf } from "../../themeOptions";
import { TAU, glow, seeded, type Box, type Look, type Pen } from "../look";
import { restingEnd } from "../standing";
import { nightInks } from "./inks";

type Figure = { stars: number[][]; lines: number[][] };
type Link = [x: number, y: number, size: number];

/** The figures as they stand in the sky: x, y and size of each star, then which of them are joined. */
export const FIGURES = {
  plough: {
    stars: [
      [0, 8, 2],
      [22, 0, 1.8],
      [38, 8, 1.8],
      [54, 14, 1.6],
      [58, 30, 1.8],
      [84, 34, 1.8],
      [88, 14, 2.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
      [6, 3],
    ],
  },
  cassiopeia: {
    stars: [
      [0, 4, 1.8],
      [16, 18, 2],
      [30, 6, 2],
      [46, 20, 1.7],
      [62, 8, 1.7],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
    ],
  },
  hunter: {
    stars: [
      [6, 0, 2.3],
      [34, 4, 1.9],
      [15, 29, 1.7],
      [20, 27.4, 1.7],
      [25, 25.6, 1.7],
      [10, 54, 1.8],
      [37, 50, 2.4],
      [20, -12, 1.2],
    ],
    lines: [
      [0, 1],
      [0, 2],
      [1, 4],
      [2, 3],
      [3, 4],
      [2, 5],
      [4, 6],
      [5, 6],
      [0, 7],
      [1, 7],
    ],
  },
  swan: {
    stars: [
      [0, 0, 2.2],
      [14, 13, 1.8],
      [30, 28, 1.4],
      [50, 46, 1.7],
      [26, -4, 1.6],
      [2, 28, 1.6],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [4, 1],
      [1, 5],
    ],
  },
  lyre: {
    stars: [
      [0, 0, 2.5],
      [7, 6, 1.2],
      [4, 20, 1.3],
      [12, 22, 1.4],
      [14, 9, 1.2],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 1],
    ],
  },
  crown: {
    stars: [
      [0, 2, 1.2],
      [3, 12, 1.4],
      [11, 19, 2.2],
      [21, 21, 1.4],
      [31, 18, 1.3],
      [38, 9, 1.2],
      [38, 0, 1.1],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 6],
    ],
  },
  dolphin: {
    stars: [
      [0, 6, 1.5],
      [9, 0, 1.4],
      [15, 8, 1.3],
      [7, 14, 1.6],
      [1, 32, 1.3],
    ],
    lines: [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0],
      [3, 4],
    ],
  },
};

/** How high the five stars over a card are, from the first on, as shares of the room there is: a dipper, a bow and a snake. */
const HEIGHTS = [[0.2, 0.75, 0.42, 0, 0.84], [0, 0.5, 0.84, 0.62, 0.1], [0.84, 0.16, 0, 0.6, 0.5]];
/** How far beside what stands on a card they begin. */
const BESIDE = 25;

export function stars(look: Look) {
  const own = ownOf("night_sky", look);
  const { light, tone } = look;
  const { blue: BL, gold: GO } = nightInks(look);
  const starInk = light ? tone(0.62, BL) : "#f2f5ff";

  /** A four-pointed glint. */
  const spark = (g: Pen, x: number, y: number, R: number, k: string, a = 1) => {
    g.save();
    g.translate(x, y);
    g.globalAlpha *= a;
    g.fillStyle = k;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const A = (i * Math.PI) / 2;
      g.lineTo(Math.cos(A) * R, Math.sin(A) * R);
      g.quadraticCurveTo(0, 0, Math.cos(A + Math.PI / 2) * R, Math.sin(A + Math.PI / 2) * R);
    }
    g.fill();
    g.restore();
  };

  /** A constellation, `al` of it showing. Only the first `found` of its stars are bright and joined; the rest are faint. */
  const figure = (g: Pen, { stars, lines }: Figure, x: number, y: number, s: number, al: number, found = stars.length) => {
    const P = stars.map(([a, b, r]) => [x + a * s, y + b * s, r]);
    g.strokeStyle = tone(light ? 0.42 : 0.5, BL);
    g.lineWidth = 0.7;
    for (const [a, b] of own.figures ? lines : []) {
      const A = P[a],
        B = P[b],
        d = Math.hypot(B[0] - A[0], B[1] - A[1]),
        o = 3.4 / d;
      if (Math.max(a, b) >= found) continue;
      g.globalAlpha = al * 0.85;
      g.beginPath();
      g.moveTo(A[0] + (B[0] - A[0]) * o, A[1] + (B[1] - A[1]) * o);
      g.lineTo(A[0] + (B[0] - A[0]) * (1 - o), A[1] + (B[1] - A[1]) * (1 - o));
      g.stroke();
    }
    for (const [i, [X, Y, r]] of P.entries()) {
      if (i >= found) {
        g.globalAlpha = light ? 0.5 : 0.62;
        g.fillStyle = starInk;
        g.beginPath();
        g.arc(X, Y, r * 0.5, 0, TAU);
        g.fill();
        continue;
      }
      g.globalAlpha = al;
      if (!light) {
        glow(g, X, Y, r * 3.6, [190, 210, 255], 0.4);
      }
      g.fillStyle = starInk;
      g.beginPath();
      g.arc(X, Y, r * 0.62, 0, TAU);
      g.fill();
      spark(g, X, Y, r * 1.9, starInk, 0.8);
    }
    g.globalAlpha = 1;
  };

  /** A shooting star, `p` of the way down its path from x, y. */
  const meteor = (g: Pen, p: number, x: number, y: number, L: number, a = 0.42) => {
    if (own.shooting === "never" || p < 0 || p > 1) return;
    const e = 1 - (1 - p) ** 1.7,
      X = x - Math.cos(a) * L * e,
      Y = y + Math.sin(a) * L * e,
      l = 46 * Math.sin(p * Math.PI),
      G = g.createLinearGradient(X, Y, X + Math.cos(a) * l, Y - Math.sin(a) * l);
    G.addColorStop(0, `rgba(235,242,255,${Math.sin(p * Math.PI)})`);
    G.addColorStop(1, "rgba(200,215,255,0)");
    g.strokeStyle = G;
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(X, Y);
    g.lineTo(X + Math.cos(a) * l, Y - Math.sin(a) * l);
    g.stroke();
    spark(g, X, Y, 2.4, "#fff", Math.sin(p * Math.PI));
  };

  /** Stars caught on the top edge of a box, near one end. */
  const chain = (b: Box, seed: number, n: number): Link[] => {
    const q = seeded(seed * 71 + 3),
      right = q() < 0.5,
      L = Math.min(b.w * 0.44, n * 19),
      x0 = right ? b.x + b.w - b.r - L : b.x + b.r * 0.8;
    return Array.from({ length: n }, (_, i) => [
      x0 + (L * (i + 0.2 + q() * 0.5)) / n,
      b.y - (i % 2 ? 1.5 + q() * 2.5 : 5 + q() * 6),
      1.1 + q() * 1,
    ]);
  };

  /** Five stars in a row over a box, beside what stands `at` a place on it, or near an end. `isLow` tells whether a stretch has no room for more than a flat row. */
  const chainOver = (box: Box, index: number, at: number | null, isLow: (from: number, long: number) => boolean): Link[] => {
    const { w, r } = box;
    const q = seeded(index * 71 + 3);
    const end = restingEnd(box, index);
    const toRight = (at ?? end) < w / 2;
    // How far in from the end of the card that they lie at.
    const start = at === null ? Math.max(r + 6, (toRight ? end : w - end) - 40) : (toRight ? at : w - at) + BESIDE;
    const long = Math.min(70 + q() * 20, w - r - start);
    const from = toRight ? start : w - start - long;
    const [low, high] = isLow(from, long) ? [2.6, 6] : [4, 12];
    const heights = HEIGHTS[index % HEIGHTS.length];
    return heights.map((up, i) => {
      const along = (i + (i % 4 ? (q() - 0.5) * 0.5 : 0)) / (heights.length - 1);
      return [from + long * (toRight ? along : 1 - along), -(low + (high - low) * Math.min(1, up + q() * 0.16)), 1.2 + q() * 0.9];
    });
  };

  /** Those stars and the line that joins them, drawn as far as `u`; `al` of it shows. */
  const drawChain = (g: Pen, P: Link[], u = 1, al = 1) => {
    g.strokeStyle = tone(light ? 0.44 : 0.5, BL);
    g.lineWidth = 0.7;
    const n = (P.length - 1) * u;
    for (let i = 0; i < P.length - 1; i++) {
      const k = Math.max(0, Math.min(1, n - i));
      if (!k) break;
      const [A, B] = [P[i], P[i + 1]];
      g.globalAlpha = al * 0.85;
      g.beginPath();
      g.moveTo(A[0], A[1]);
      g.lineTo(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k);
      g.stroke();
    }
    for (const [x, y, r] of P) {
      g.globalAlpha = al;
      spark(g, x, y, r * 2, light ? tone(0.8, BL) : "#eef3ff");
      g.fillStyle = light ? tone(0.8, BL) : "#fff";
      g.beginPath();
      g.arc(x, y, r * 0.6, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** A few stars along the top edge of a box, at night: by day they would look like dirt on it. */
  const dust = (g: Pen, b: Box, seed: number, n: number) => {
    if (light) return;
    const q = seeded(seed * 17 + 2),
      right = q() < 0.5;
    for (let i = 0; i < n; i++) {
      const u = q() ** 1.7 * Math.min(b.w * 0.7, 170),
        x = right ? b.x + b.w - b.r - u : b.x + b.r + u;
      g.globalAlpha = 0.4 + q() * 0.5;
      g.fillStyle = q() < 0.7 ? "#dfe8ff" : `rgb(${GO})`;
      g.beginPath();
      g.arc(x, b.y - 0.6 - q() ** 2 * 4, 0.45 + q() * 0.6, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  return { spark, figure, meteor, chain, chainOver, drawChain, dust };
}
