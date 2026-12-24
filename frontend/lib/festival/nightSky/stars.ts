import { ownOf } from "../../themeOptions";
import { TAU, glow, seeded, type Box, type Look, type Pen } from "../look";
import { restingEnd } from "../standing";
import { nightInks } from "./inks";

type Figure = { stars: number[][]; lines: number[][] };
/** A figure where it is drawn. */
export type Joined = { stars: [x: number, y: number, size: number][]; lines: number[][] };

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

/** Those that are still known where there is little height, as over a card. */
const OVER_EDGES = ["plough", "cassiopeia", "crown"] as const;
/** How far beside what stands on a card one begins. */
const BESIDE = 27;
/** How far stars keep from the middle of something small. */
const CLEAR = 18;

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

  /** One of the figures over a box, beside what stands `at` a place on it, or near an end. `roomFor` tells how high it may reach over a stretch. */
  const overEdge = (box: Box, index: number, at: number | null, roomFor: (from: number, long: number) => number): Joined => {
    const { w, r } = box;
    const q = seeded(index * 71 + 3);
    const { stars, lines } = FIGURES[OVER_EDGES[index % OVER_EDGES.length]];
    const end = restingEnd(box, index);
    const toRight = (at ?? end) < w / 2;
    // How far in from the end of the card that it is at.
    const start = at === null ? Math.max(r + 6, (toRight ? end : w - end) - 30) : (toRight ? at : w - at) + BESIDE;
    const [wide, tall] = [0, 1].map((axis) => Math.max(...stars.map((star) => star[axis])));
    const long = Math.min(56 + q() * 12, w - r - start);
    const from = toRight ? start : w - start - long;
    const room = roomFor(from, long);
    const low = Math.min(9, room * 0.25);
    const high = Math.min(room, low + (long / wide) * tall);
    return { lines, stars: stars.map(([x, y, size]) => [from + (x / wide) * long, -high + (y / tall) * (high - low), size * (0.5 + q() * 0.55)]) };
  };

  /** A constellation over an edge, its lines drawn as far as `u`; `al` of it shows. The brightest star is golden, and the faintest are only dots. */
  const drawJoined = (g: Pen, { stars, lines }: Joined, u = 1, al = 1) => {
    g.strokeStyle = tone(light ? 0.4 : 0.5, BL);
    g.lineWidth = 0.55;
    for (const [i, [a, b]] of (own.figures ? lines : []).entries()) {
      const k = Math.min(1, lines.length * u - i);
      if (k <= 0) break;
      const [A, B] = [stars[a], stars[b]];
      g.globalAlpha = al * (light ? 0.5 : 0.6);
      g.beginPath();
      g.moveTo(A[0], A[1]);
      g.lineTo(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k);
      g.stroke();
    }
    const brightest = Math.max(...stars.map(([, , size]) => size));
    for (const [x, y, size] of stars) {
      const ink = size === brightest ? (light ? tone(0.86, GO) : "#ffe6ae") : light ? tone(0.72, BL) : "#eef3ff";
      g.globalAlpha = al;
      if (!light && size > 1.2) glow(g, x, y, size * 3, [190, 210, 255], 0.34);
      if (size > 1) spark(g, x, y, size * 2.3, ink);
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x, y, size * 0.56, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  /** A few stars just over the top edge of a box, at night: by day they would look like dirt on it. They keep clear of what stands at `clearOf`. */
  const dust = (g: Pen, b: Box, seed: number, n: number, clearOf: number | null = null) => {
    if (light) return;
    const q = seeded(seed * 17 + 2),
      right = q() < 0.5;
    for (let i = 0; i < n; i++) {
      const u = q() ** 1.7 * Math.min(b.w * 0.7, 170),
        along = right ? b.x + b.w - b.r - u : b.x + b.r + u,
        x = clearOf !== null && Math.abs(along - clearOf) < CLEAR ? clearOf + (along < clearOf ? -1 : 1) * (CLEAR + q() * 8) : along,
        y = b.y - 1.6 - q() * 6.4,
        ink = q() < 0.7 ? "#dfe8ff" : `rgb(${GO})`;
      g.globalAlpha = 0.45 + q() * 0.5;
      if (i % 3 === 0) {
        spark(g, x, y, 1.6 + q() * 1.2, ink);
        continue;
      }
      g.fillStyle = ink;
      g.beginPath();
      g.arc(x, y, 0.35 + q() * 0.5, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  };

  return { spark, figure, meteor, overEdge, drawJoined, dust };
}
