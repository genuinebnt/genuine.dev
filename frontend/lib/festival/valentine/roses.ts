import { branches, type Pt } from "../branches";
import { TAU, seeded, type Look, type Pen } from "../look";
import { fill } from "../pen";
import { valentineInks } from "./inks";

/** Roses and what goes with them. */
export function roses(look: Look) {
  const { light, tone } = look;
  const { petals: RS, leaf: GRN } = valentineInks(look);
  const { limb, twigs, leaf } = branches(look);

  /** The outline of a heart, `s` from its middle to its point: left for the caller to fill or stroke. */
  const heart = (g: Pen, x: number, y: number, s: number, a = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(s, s);
    g.beginPath();
    g.moveTo(0, 0.9);
    g.bezierCurveTo(-1.5, -0.2, -1.05, -1.15, -0.48, -1);
    g.bezierCurveTo(-0.2, -0.94, 0, -0.7, 0, -0.5);
    g.bezierCurveTo(0, -0.7, 0.2, -0.94, 0.48, -1);
    g.bezierCurveTo(1.05, -1.15, 1.5, -0.2, 0, 0.9);
    g.closePath();
    g.restore();
  };

  /** A rose from above: petals wrapped round each other, tighter towards the middle. */
  const rose = (g: Pen, x: number, y: number, R: number, rot = 0, k = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    const rings = [
      [5, 0.62, 0.52],
      [5, 0.4, 0.42],
      [4, 0.2, 0.32],
    ];
    rings.forEach(([n, d, s], j) => {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + j * 0.6;
        g.save();
        g.rotate(a);
        g.translate(R * d, 0);
        g.fillStyle = tone(k * (light ? 0.94 : 0.86), j === 0 ? RS.a : j === 1 ? (i % 2 ? RS.a : RS.b) : RS.b);
        g.beginPath();
        g.ellipse(0, 0, R * s * 0.82, R * s * 1.12, 0, 0, TAU);
        g.fill();
        g.strokeStyle = tone(k * (light ? 0.7 : 0.62), RS.d);
        g.lineWidth = Math.max(0.3, R * 0.055);
        g.beginPath();
        g.ellipse(-R * 0.05, 0, R * s * 0.82, R * s * 1.12, 0, -1.25, 1.25);
        g.stroke();
        g.restore();
      }
    });
    g.fillStyle = tone(k * 0.95, RS.b);
    g.beginPath();
    g.arc(0, 0, R * 0.26, 0, TAU);
    g.fill();
    g.strokeStyle = tone(k * 0.8, RS.d);
    g.lineWidth = Math.max(0.35, R * 0.07);
    g.beginPath();
    for (let i = 0; i <= 22; i++) {
      const a = (i / 22) * TAU * 1.5,
        r = R * 0.03 + (R * 0.26 * i) / 22;
      g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    g.stroke();
    g.restore();
  };

  const leaflet = (g: Pen, x: number, y: number, a: number, l: number, k = 1) => {
    leaf(g, x, y, a, l, tone(k * (light ? 0.72 : 0.6), GRN));
  };

  const bud = (g: Pen, x: number, y: number, R: number, a: number, k = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(a + Math.PI / 2);
    g.fillStyle = tone(k * 0.88, RS.b);
    g.beginPath();
    g.moveTo(0, 0);
    g.bezierCurveTo(-R * 1.1, -R * 0.5, -R * 0.7, -R * 1.7, 0, -R * 2);
    g.bezierCurveTo(R * 0.7, -R * 1.7, R * 1.1, -R * 0.5, 0, 0);
    g.fill();
    g.strokeStyle = tone(k * 0.66, RS.d);
    g.lineWidth = 0.4;
    g.beginPath();
    g.moveTo(-R * 0.1, -R * 1.9);
    g.quadraticCurveTo(R * 0.6, -R * 1.1, -R * 0.2, -R * 0.3);
    g.stroke();
    g.fillStyle = tone(k * 0.7, GRN);
    g.beginPath();
    g.moveTo(-R * 0.8, -R * 0.9);
    g.quadraticCurveTo(-R * 0.5, 0, 0, R * 0.3);
    g.quadraticCurveTo(R * 0.5, 0, R * 0.8, -R * 0.9);
    g.quadraticCurveTo(R * 0.2, -R * 0.4, 0, -R * 1);
    g.quadraticCurveTo(-R * 0.2, -R * 0.4, -R * 0.8, -R * 0.9);
    g.fill();
    g.restore();
  };

  /** Three rose petals, 1 long from where they grew to their wide end: a notched one, one curled along a side and one that is cupped. */
  const PETALS = [
    "M-.5 .02 C-.42 -.3 -.06 -.54 .26 -.5 C.44 -.48 .54 -.3 .44 -.08 C.6 .04 .56 .34 .34 .42 C.04 .5 -.36 .28 -.5 .02 Z",
    "M-.5 .1 C-.36 -.24 .02 -.5 .4 -.4 C.62 -.32 .58 .06 .4 .18 C.12 .36 -.26 .34 -.5 .1 Z",
    "M-.46 .16 C-.5 -.22 -.24 -.52 .1 -.5 C.42 -.48 .56 -.2 .48 .12 C.3 .4 -.24 .42 -.46 .16 Z",
  ];
  /** One loose petal, deep where it grew and pale at its rim. `turn` is how much of its face shows, and below 0 it is the back; `kind` is one of the three. */
  const petal = (g: Pen, x: number, y: number, a: number, l: number, turn = 1, kind = 0) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(l, l * Math.max(0.24, Math.abs(turn)));
    const shade = g.createLinearGradient(-0.5, 0.2, 0.42, -0.4);
    shade.addColorStop(0, tone(light ? 0.94 : 0.86, RS.b));
    shade.addColorStop(0.5, tone(light ? 0.9 : 0.94, turn < 0 ? RS.b : RS.a));
    shade.addColorStop(1, tone(light ? 0.9 : 0.96, turn < 0 ? RS.a : RS.pale));
    fill(g, shade, PETALS[kind % 3]);
    // The rim that has curled over.
    if (kind % 3 === 1) fill(g, tone(light ? 0.9 : 0.94, RS.pale), "M-.44 .02 C-.3 -.26 .04 -.5 .4 -.4 C.2 -.34 -.14 -.2 -.44 .02 Z");
    g.restore();
  };

  /** A spray of roses along a limb; `nr` is the share of its twigs that end in one. */
  const spray = (g: Pen, P: Pt[], w: number, seed: number, nr: number, step = 17) => {
    const r = seeded(seed),
      wood = tone(light ? 0.44 : 0.4, light ? [112, 84, 74] : [170, 140, 130]);
    const S = limb(g, P, w, 1.2, wood, r),
      tips = twigs(g, S, r, wood, step, 38, 1.7, 0.12, 2);
    const Q = tips.slice();
    S.forEach((p, i) => {
      if (i % 6 === 3) Q.push([...p, r() * TAU]);
    });
    for (const [x, y, a] of Q)
      for (let k = 0; k < 2; k++) leaflet(g, x + (r() - 0.5) * 4, y + (r() - 0.5) * 4, a + (r() - 0.5) * 2.4, 6 + r() * 5, 0.8 + r() * 0.3);
    const pick = tips.filter(() => r() < nr);
    pick.forEach(([x, y, a], i) => {
      if (i % 3 === 2) bud(g, x, y, 2.6 + r(), a);
      else rose(g, x, y, 5 + r() * 3.6, r() * TAU);
    });
  };

  return { heart, rose, leaflet, bud, petal, spray };
}
