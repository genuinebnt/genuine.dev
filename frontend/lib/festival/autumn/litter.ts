import { TAU, type Look, type Pen, type Rand, type Rgb } from "../look";
import { at } from "../pen";
import { autumnInks } from "./inks";

/** Half a maple leaf's outline, from its tip round to the stalk. */
const LOBES: [number, number][] = [
  [0, -1],
  [0.13, -0.66],
  [0.3, -0.72],
  [0.26, -0.44],
  [0.52, -0.56],
  [0.6, -0.42],
  [0.95, -0.38],
  [0.78, -0.16],
  [0.86, -0.02],
  [0.5, 0.12],
  [0.56, 0.34],
  [0.3, 0.3],
  [0.08, 0.36],
];

/** What falls and what grows under the trees. */
export function litter(look: Look) {
  const { light, tone } = look;
  const { leaves: LEAVES, bark } = autumnInks(look);
  const CREAM = light ? [255, 246, 232] : [238, 222, 198];

  /** One of the five leaf colours. */
  const leafInk = (q: Rand) => tone((light ? 0.72 : 0.64) + q() * 0.18, LEAVES[Math.floor(q() * 5)]);

  /** A maple leaf with its veins and stalk; `turn` flattens it as it tumbles. */
  const maple = (g: Pen, x: number, y: number, a: number, l: number, k: string, turn = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(l * 0.62, l * 0.62 * (Math.abs(turn) < 0.24 ? 0.24 : turn));
    g.fillStyle = k;
    g.beginPath();
    LOBES.forEach((p, i) => (i ? g.lineTo(...p) : g.moveTo(...p)));
    LOBES.slice(1)
      .reverse()
      .forEach((p) => g.lineTo(-p[0], p[1]));
    g.closePath();
    g.fill();
    g.strokeStyle = k;
    g.lineWidth = 0.08;
    g.beginPath();
    g.moveTo(0, 0.3);
    g.quadraticCurveTo(0.02, 0.6, 0.12, 0.84);
    g.stroke();
    if (l > 5) {
      g.strokeStyle = light ? "rgba(255,240,220,.5)" : "rgba(20,10,4,.42)";
      g.lineWidth = 0.05;
      g.beginPath();
      g.moveTo(0, 0.34);
      g.lineTo(0, -0.76);
      for (const s of [1, -1]) {
        g.moveTo(0, 0.2);
        g.lineTo(0.7 * s, -0.3);
        g.moveTo(0, 0.26);
        g.lineTo(0.42 * s, 0.2);
        g.moveTo(0, -0.2);
        g.lineTo(0.18 * s, -0.5);
      }
      g.stroke();
    }
    g.restore();
  };

  /** An oak leaf, `l` long, pointing along `a`. */
  const oak = (g: Pen, x: number, y: number, a: number, l: number, k: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.fillStyle = k;
    g.beginPath();
    // Few and deep lobes, the widest beyond its middle: with many small ones it looks like a caterpillar.
    for (const m of [-1, 1]) {
      g.moveTo(0, 0);
      g.bezierCurveTo(l * 0.06, m * l * 0.12, l * 0.12, m * l * 0.26, l * 0.24, m * l * 0.2);
      g.quadraticCurveTo(l * 0.3, m * l * 0.14, l * 0.32, m * l * 0.08);
      g.bezierCurveTo(l * 0.34, m * l * 0.34, l * 0.6, m * l * 0.44, l * 0.62, m * l * 0.12);
      g.bezierCurveTo(l * 0.68, m * l * 0.32, l * 0.9, m * l * 0.3, l * 0.86, m * l * 0.1);
      g.quadraticCurveTo(l * 1.02, m * l * 0.12, l, 0);
    }
    g.fill();
    g.strokeStyle = k;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(-l * 0.22, l * 0.03);
    g.stroke();
    g.strokeStyle = light ? "rgba(255,240,220,.5)" : "rgba(20,10,4,.4)";
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(l * 0.9, 0);
    g.stroke();
    g.restore();
  };

  /** A leaf that has come to rest on an edge at x, y, `l` long. It is seen from the side, so it is flatter, and it never lies quite level. */
  const lyingLeaf = (g: Pen, x: number, y: number, q: Rand, l: number) =>
    at(g, x, y - l * 0.24, (q() - 0.5) * 0.7, 1, () => {
      g.scale(1, 0.6 + q() * 0.12);
      if (q() < 0.72) maple(g, 0, 0, q() * TAU, l, leafInk(q));
      else oak(g, -l * 0.5, 0, q() < 0.5 ? 0 : 0.3, l, leafInk(q));
    });

  /** An acorn hanging from its stalk, or lying on its side when `a` turns it. */
  const acorn = (g: Pen, x: number, y: number, s: number, a = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(s, s);
    g.fillStyle = tone(light ? 0.78 : 0.74, [186, 124, 62]);
    g.beginPath();
    g.moveTo(-2.7, -0.6);
    g.bezierCurveTo(-3, 3.4, -1, 5.6, 0, 6.6);
    g.bezierCurveTo(1, 5.6, 3, 3.4, 2.7, -0.6);
    g.fill();
    g.strokeStyle = light ? "rgba(255,240,214,.65)" : "rgba(255,230,190,.4)";
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(-1.5, 0.6);
    g.quadraticCurveTo(-1.6, 3, -0.6, 4.6);
    g.stroke();
    g.fillStyle = tone(light ? 0.8 : 0.62, [112, 78, 52]);
    g.beginPath();
    g.moveTo(-3.6, -0.4);
    g.bezierCurveTo(-3.8, -3.4, 3.8, -3.4, 3.6, -0.4);
    g.quadraticCurveTo(0, 0.7, -3.6, -0.4);
    g.fill();
    g.strokeStyle = tone(light ? 0.5 : 0.8, [150, 112, 80]);
    g.lineWidth = 0.35;
    g.beginPath();
    for (let i = -2; i <= 2; i++) {
      g.moveTo(i * 1.3 - 0.5, -2.2 + Math.abs(i) * 0.4);
      g.lineTo(i * 1.4 + 0.4, -0.4);
      g.moveTo(i * 1.3 + 0.7, -2.2 + Math.abs(i) * 0.4);
      g.lineTo(i * 1.4 - 0.5, -0.4);
    }
    g.stroke();
    g.strokeStyle = tone(light ? 0.8 : 0.62, [112, 78, 52]);
    g.lineWidth = 0.9;
    g.beginPath();
    g.moveTo(0, -2.4);
    g.quadraticCurveTo(0.2, -4, 1, -4.6);
    g.stroke();
    g.restore();
  };

  /** A mushroom standing on x, y; `k` is its cap's colour. */
  const mushroom = (g: Pen, x: number, y: number, s: number, k: Rgb, lean = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(lean);
    g.scale(s, s);
    g.fillStyle = tone(light ? 0.9 : 0.78, CREAM);
    g.strokeStyle = tone(light ? 0.36 : 0.44, bark);
    g.lineWidth = 0.5;
    g.beginPath();
    g.moveTo(-1.5, -7);
    g.quadraticCurveTo(-1.2, -3, -2.1, 0);
    g.lineTo(2.1, 0);
    g.quadraticCurveTo(1.2, -3, 1.5, -7);
    g.fill();
    g.stroke();
    g.beginPath();
    g.ellipse(0, -7.2, 5, 1.3, 0, 0, TAU);
    g.fillStyle = tone(light ? 0.4 : 0.4, bark);
    g.fill();
    g.fillStyle = tone(light ? 0.8 : 0.72, k);
    g.beginPath();
    g.moveTo(-6, -7);
    g.bezierCurveTo(-5.4, -13.4, 5.4, -13.4, 6, -7);
    g.quadraticCurveTo(3, -8.2, 0, -8.1);
    g.quadraticCurveTo(-3, -8.2, -6, -7);
    g.fill();
    g.fillStyle = light ? "rgba(255,248,236,.85)" : "rgba(255,236,210,.6)";
    for (const [a, b, r] of [
      [-2.6, -9.6, 0.8],
      [0.4, -10.8, 0.9],
      [3, -9.3, 0.65],
      [-0.6, -9, 0.45],
    ]) {
      g.beginPath();
      g.ellipse(a, b, r, r * 0.75, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  };

  return { leafInk, maple, oak, lyingLeaf, acorn, mushroom };
}
