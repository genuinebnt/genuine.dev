import { TAU, seeded, type Look, type Pen, type Rand } from "../look";
import { fill } from "../pen";
import { lunarInks } from "./inks";

/** Three petals, 1 long: a round one, one that is cupped and one curled up at a side. */
const PETALS = [
  "M-.5 0 C-.34 -.5 .1 -.6 .36 -.42 C.6 -.22 .56 .24 .34 .42 C.06 .58 -.36 .44 -.5 0 Z",
  "M-.48 .14 C-.5 -.3 -.2 -.56 .14 -.52 C.46 -.48 .58 -.14 .46 .16 C.24 .4 -.28 .4 -.48 .14 Z",
  "M-.5 .16 C-.4 -.1 -.06 -.24 .14 -.52 C.46 -.5 .6 -.16 .44 .14 C.2 .42 -.28 .38 -.5 .16 Z",
];

/** Plum blossom: five round petals with no notch, long stamens, and hardly any stalk, on dark bare wood that turns sharply. */
export function plum(look: Look) {
  const { light, tone } = look;
  const { plum: rose, pale, deep, bark, gold } = lunarInks(look);

  /** `squash` flattens it when it is seen from the side. */
  const flower = (g: Pen, x: number, y: number, R: number, turn = 0, squash = 1, strength = 1, tilt = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(tilt);
    g.scale(1, squash);
    g.rotate(turn);
    const edge = tone(strength * (light ? 0.82 : 0.5), light ? deep : [170, 50, 76]);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU;
      const cx = Math.cos(a) * R * 0.54;
      const cy = Math.sin(a) * R * 0.54;
      const G = g.createRadialGradient(0, 0, R * 0.1, 0, 0, R * 1.05);
      G.addColorStop(0, tone(strength * 0.92, rose));
      G.addColorStop(0.55, tone(strength * (light ? 0.86 : 0.84), rose));
      G.addColorStop(1, tone(strength * (light ? 0.95 : 0.92), pale));
      g.fillStyle = G;
      g.beginPath();
      g.arc(cx, cy, R * 0.45, 0, TAU);
      g.fill();
      if (R > 2.4) {
        g.strokeStyle = edge;
        g.globalAlpha = 0.65;
        g.lineWidth = Math.max(0.22, R * 0.05);
        g.beginPath();
        g.arc(cx, cy, R * 0.45, a - 1.75, a + 1.75);
        g.stroke();
        g.globalAlpha = 1;
      }
    }
    if (R > 2.2) {
      g.strokeStyle = tone(strength, light ? [255, 240, 214] : [255, 226, 190]);
      g.lineWidth = Math.max(0.2, R * 0.045);
      g.beginPath();
      const tips: [number, number][] = [];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU + 0.15;
        const l = R * (0.42 + (i % 3) * 0.08);
        tips.push([Math.cos(a) * l, Math.sin(a) * l]);
        g.moveTo(0, 0);
        g.lineTo(...tips[i]);
      }
      g.stroke();
      g.fillStyle = tone(strength, light ? [228, 170, 60] : [250, 206, 116]);
      for (const [X, Y] of tips) {
        g.beginPath();
        g.arc(X, Y, R * 0.062, 0, TAU);
        g.fill();
      }
    }
    g.fillStyle = tone(strength * 0.9, gold);
    g.beginPath();
    g.arc(0, 0, R * 0.12, 0, TAU);
    g.fill();
    g.restore();
  };
  const bud = (g: Pen, x: number, y: number, R: number, strength = 1) => {
    g.fillStyle = tone(strength * 0.9, rose);
    g.beginPath();
    g.arc(x, y, R, 0, TAU);
    g.fill();
    g.fillStyle = tone(strength * (light ? 0.9 : 0.5), deep);
    g.beginPath();
    g.arc(x, y + R * 0.5, R * 0.66, 0, Math.PI);
    g.fill();
  };
  /** One loose petal, deep where it grew and pale at its round end; `turn` is how much of its face shows, and `kind` one of three shapes. */
  const petal = (g: Pen, x: number, y: number, a: number, l: number, turn = 1, strength = 1, kind = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(l, l * Math.max(0.24, Math.abs(turn)));
    const shade = g.createLinearGradient(-0.5, 0.2, 0.4, -0.4);
    shade.addColorStop(0, tone(strength * 0.92, rose));
    shade.addColorStop(0.35, tone(strength * 0.9, turn < 0 ? pale : rose));
    shade.addColorStop(1, tone(strength * 0.95, pale));
    fill(g, shade, PETALS[kind % 3]);
    g.restore();
  };
  /**
   * A flowering twig: it turns at every joint, with flowers and buds sitting close on the wood. `under` is a line that nothing on it reaches over, and `open` holds the
   * flowers of twigs beside it: where one would lie over another there is a bud, or they all become one lump.
   */
  const twig = (g: Pen, x: number, y: number, a: number, l: number, seed: number, { R = 4, w = 1.7, many = 1, under = -Infinity, open = [] as [number, number][] } = {}) => {
    const q = seeded(seed);
    const joints: [number, number, number][] = [[x, y, a]];
    let [px, py] = [x, y];
    const parts = 6;
    for (let i = 0; i < parts; i++) {
      const b = a + (i % 2 ? -1 : 1) * (0.16 + q() * 0.3);
      px += (Math.cos(b) * l) / parts;
      py += (Math.sin(b) * l) / parts;
      joints.push([px, py, b]);
    }
    const wood = tone(light ? 0.82 : 0.46, bark);
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = wood;
    for (let i = 1; i < joints.length; i++) {
      g.lineWidth = w * (1 - (i - 1) / (parts + 1));
      g.beginPath();
      g.moveTo(joints[i - 1][0], joints[i - 1][1]);
      g.lineTo(joints[i][0], joints[i][1]);
      g.stroke();
    }
    const sit: [number, number][] = [];
    for (let i = 1; i < joints.length - 1; i++) {
      const [X, Y, b] = joints[i];
      const side = i % 2 ? -1 : 1;
      const z = b + side * (0.7 + q() * 0.4);
      const L = l * 0.13 + q() * l * 0.07;
      const [ex, ey] = [X + Math.cos(z) * L, Y + Math.sin(z) * L];
      g.lineWidth = w * 0.42;
      g.beginPath();
      g.moveTo(X, Y);
      g.lineTo(ex, ey);
      g.stroke();
      bud(g, ex, Math.max(ey, under + R * 0.5), R * 0.4);
      if (q() < 0.8 * many) sit.push([X + (q() - 0.5) * 2, Y + side * R * 0.4]);
      if (q() < 0.5 * many) sit.push([(X + ex) / 2, (Y + ey) / 2]);
      if (many > 1) sit.push([X + (joints[i + 1][0] - X) * 0.5, Y + (joints[i + 1][1] - Y) * 0.5 - side * R * 0.3]);
    }
    for (const [X, at] of sit) {
      const Y = Math.max(at, under + R * 1.2);
      const [size, turn, squash, tilt] = [R * (0.8 + q() * 0.35), q() * 6, 0.72 + q() * 0.28, (q() - 0.5) * 0.9];
      if (open.some(([ox, oy]) => Math.hypot(X - ox, Y - oy) < R * 1.45)) {
        bud(g, X, Y, R * 0.42);
        continue;
      }
      open.push([X, Y]);
      flower(g, X, Y, size, turn, squash, 1, tilt);
    }
    bud(g, px, py, R * 0.42);
  };
  /** Flowers and buds round a place on a bough. */
  const cluster = (g: Pen, q: Rand, x: number, y: number, count: number, R: number, spread: number, strength = 1) => {
    for (let i = 0; i < count; i++) {
      const a = q() * TAU;
      const d = Math.sqrt(q()) * spread;
      const [X, Y] = [x + Math.cos(a) * d, y + Math.sin(a) * d * 0.8];
      if (q() < 0.2) bud(g, X, Y, R * 0.42, strength);
      else flower(g, X, Y, R * (0.76 + q() * 0.44), q() * TAU, 0.6 + q() * 0.4, strength * (0.88 + q() * 0.12), q() * 3);
    }
  };
  return { flower, bud, petal, twig, cluster };
}
