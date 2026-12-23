import { TAU, seeded, type Look, type Pen } from "../look";
import { fill, line } from "../pen";
import { holiInks } from "./inks";

/** Palash, the flame of the forest: it flowers on bare wood just before Holi, and its petals give the old orange dye. */
export function palash(look: Look) {
  const { light, tone } = look;
  const { bark } = holiInks(look);
  const flame = tone(light ? 0.94 : 0.86, light ? [238, 92, 42] : [244, 116, 66]);
  const lit = tone(light ? 0.86 : 0.94, light ? [250, 142, 74] : [252, 160, 104]);
  const deep = tone(light ? 0.94 : 0.7, light ? [204, 62, 30] : [226, 84, 44]);
  const cup = tone(light ? 0.86 : 0.42, light ? [92, 82, 54] : [150, 150, 118]);
  const wood = tone(light ? 0.74 : 0.42, bark);

  /** One flower, `l` long, its cup at x, y and its petals curling over along `a`, like a parrot's beak. */
  const flower = (g: Pen, x: number, y: number, a: number, l: number, flip = 1) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(l / 10, (l / 10) * flip);
    fill(g, deep, "M1 0 C3 -4.4 8 -5.6 11.4 -2.6 C8.6 -2.6 6 -.6 4 1.4 Z");
    fill(g, flame, "M1 0 C3.6 -2 8.4 -2 10.6 2.6 C7.6 1 4.6 1.8 2.4 2 Z");
    fill(g, lit, "M1 .6 C1.6 3.4 4.8 6 9 4.8 C6.6 3.8 5 2 3.4 .4 Z");
    line(g, lit, 0.4, "M3 -1.6 C5.4 -3.8 8 -4.2 10 -3");
    fill(g, cup, "M-.6 0 C-.6 -1.1 1 -1.3 1.9 -.8 C2.5 -.4 2.5 .6 1.9 .9 C1 1.4 -.6 1.1 -.6 0 Z");
    g.restore();
  };
  const bud = (g: Pen, x: number, y: number, r: number) => {
    g.fillStyle = cup;
    g.beginPath();
    g.ellipse(x, y, r, r * 0.8, 0.5, 0, TAU);
    g.fill();
  };
  /** A spray of flowers standing along a short stalk from x, y. */
  const spray = (g: Pen, x: number, y: number, a: number, l: number, seed: number, size = 7) => {
    const q = seeded(seed * 13 + 1);
    line(g, cup, Math.max(0.6, size * 0.09), `M${x} ${y} L${x + Math.cos(a) * l} ${y + Math.sin(a) * l}`);
    // They crowd round the stalk and curve up out of it, the lowest ones open widest.
    const count = Math.max(5, Math.round(l / (size * 0.42)));
    for (let i = 0; i < count; i++) {
      const u = 0.24 + (i / count) * 0.66;
      const side = i % 2 ? 1 : -1;
      flower(g, x + Math.cos(a) * l * u, y + Math.sin(a) * l * u, a + side * (1.15 - u * 0.75 + q() * 0.4), size * (1.7 - u * 0.75) * (0.85 + q() * 0.3), -side);
    }
    for (let i = 0; i < 3; i++) bud(g, x + Math.cos(a) * l * (0.94 + i * 0.07) + (q() - 0.5) * 2, y + Math.sin(a) * l * (0.94 + i * 0.07) + (q() - 0.5) * 2, size * (0.15 - i * 0.025));
  };
  /** A bare twig with sprays at its joints. */
  const twig = (g: Pen, x: number, y: number, a: number, l: number, seed: number, { size = 6, w = 2 } = {}) => {
    const q = seeded(seed * 5 + 2);
    let [px, py] = [x, y];
    const parts = Math.max(3, Math.round(l / 24));
    const joints: [number, number, number][] = [];
    g.strokeStyle = wood;
    for (let i = 0; i < parts; i++) {
      const b = a + (i % 2 ? -1 : 1) * (0.14 + q() * 0.26);
      const [nx, ny] = [px + (Math.cos(b) * l) / parts, py + (Math.sin(b) * l) / parts];
      g.lineWidth = w * (1 - (i / parts) * 0.6);
      g.beginPath();
      g.moveTo(px, py);
      g.lineTo(nx, ny);
      g.stroke();
      [px, py] = [nx, ny];
      joints.push([px, py, b]);
    }
    joints.forEach(([X, Y, b], i) => {
      const last = i === joints.length - 1;
      if (last || q() < 0.86) spray(g, X, Y, last ? b : b + (i % 2 ? 1 : -1) * (0.8 + q() * 0.4), size * (last ? 2.8 : 2.1), seed + i, size);
    });
  };
  /** One petal come loose. */
  const petal = (g: Pen, x: number, y: number, a: number, l: number, turn: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.scale(l / 10, (l / 10) * Math.max(0.3, Math.abs(turn)));
    fill(g, turn < 0 ? deep : flame, "M-5 0 C-2.4 -3.6 2.6 -4 5 -.6 C2.4 -.8 0 .8 -5 0 Z");
    g.restore();
  };
  return { flower, spray, twig, petal, wood };
}
