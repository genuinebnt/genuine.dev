import { branches } from "../branches";
import { TAU, seeded, type Look, type Pen } from "../look";
import { autumnInks } from "./inks";
import { litter } from "./litter";

/** The trees, the grass between them, and who lives there. */
export function wood(look: Look) {
  const { light, tone } = look;
  const { leaves, bark, moss } = autumnInks(look);
  const { limb } = branches(look);
  const { maple } = litter(look);

  /** A hedgehog facing left, with a leaf caught in its spines. It sniffs now and then. */
  const hedgehog = (g: Pen, x: number, y: number, s: number, t: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const sp = tone(light ? 0.72 : 0.6, [104, 80, 66]),
      sp2 = tone(light ? 0.44 : 0.84, [176, 148, 122]),
      f = tone(light ? 0.86 : 0.78, light ? [198, 154, 112] : [206, 170, 130]),
      n = Math.sin(t * 2) > 0.7 ? 0.5 : 0;
    g.fillStyle = tone(0.66, [140, 104, 76]);
    for (const X of [-7, -3.4, 6, 9]) {
      g.beginPath();
      g.ellipse(X, -0.4, 1.7, 1.2, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = sp;
    g.beginPath();
    g.moveTo(-9, -1);
    g.bezierCurveTo(-10, -14, 2, -18, 9, -14);
    g.bezierCurveTo(16, -10, 16, -2, 13, -1);
    g.closePath();
    g.fill();
    const q = seeded(6);
    for (let i = 0; i < 95; i++) {
      const u = q(),
        v = q(),
        X = -8 + u * 22,
        h = 15.4 * Math.sqrt(Math.max(0, 1 - ((X - 3) / 12.4) ** 2)),
        Y = -1.4 - v * h,
        a = -Math.PI / 2 + (X - 1) * 0.055 + 0.32;
      g.strokeStyle = q() < 0.5 ? sp2 : sp;
      g.lineWidth = 0.55;
      g.beginPath();
      g.moveTo(X, Y);
      g.lineTo(X + Math.cos(a) * 3.4, Y + Math.sin(a) * 3.4);
      g.stroke();
    }
    g.fillStyle = f;
    g.beginPath();
    g.moveTo(-16.4 - n, -3.6);
    g.bezierCurveTo(-13, -5, -11, -9.4, -7, -9.4);
    g.bezierCurveTo(-4, -7, -4, -2, -6, -0.4);
    g.bezierCurveTo(-10, 0.2, -14, -1.4, -16.4 - n, -3.6);
    g.fill();
    g.fillStyle = "#2a2028";
    g.beginPath();
    g.arc(-16.2 - n, -3.7, 1.1, 0, TAU);
    g.arc(-10.6, -5.4, 0.8, 0, TAU);
    g.fill();
    g.fillStyle = tone(0.6, [176, 126, 96]);
    g.beginPath();
    g.ellipse(-6, -8.6, 1.6, 1.9, 0.3, 0, TAU);
    g.fill();
    maple(g, 5, -16, 0.5, 9, tone(0.84, leaves[1]));
    g.restore();
  };

  /** A tree in leaf, made of small dabs. `k` is its colour in `leaves`, `a` how strong it stands out. One that is still `green` has not turned yet. */
  const tree = (g: Pen, seed: number, x: number, y: number, h: number, k: number, a: number, green = false) => {
    const summer = light ? [[132, 150, 80], [164, 172, 94]] : [[126, 138, 78], [156, 164, 92]];
    const q = seeded(seed),
      w = h * 0.36,
      tr = tone(a * 0.9, bark);
    limb(
      g,
      [
        [x, y],
        [x + (q() - 0.5) * 2, y - h * 0.3],
        [x + (q() - 0.5) * 4, y - h * 0.62],
      ],
      h * 0.055,
      h * 0.02,
      tr,
      q,
    );
    for (let i = 0; i < 4; i++)
      limb(
        g,
        [
          [x, y - h * (0.26 + i * 0.07)],
          [x + (i % 2 ? 1 : -1) * w * 0.4, y - h * (0.42 + i * 0.08)],
          [x + (i % 2 ? 1 : -1) * w * 0.7, y - h * (0.5 + i * 0.09)],
        ],
        h * 0.02,
        0.4,
        tr,
        q,
      );
    const crown = [
      [0, -0.76, 0.3, 0.22],
      [-0.24, -0.56, 0.26, 0.2],
      [0.25, -0.58, 0.26, 0.2],
      [0, -0.52, 0.3, 0.2],
      [-0.13, -0.86, 0.18, 0.13],
      [0.15, -0.86, 0.16, 0.12],
      [-0.36, -0.44, 0.15, 0.11],
      [0.37, -0.46, 0.15, 0.11],
    ];
    for (let pass = 0; pass < 3; pass++)
      for (const [cx, cy, rx, ry] of crown) {
        const n = h * (0.42 - pass * 0.1);
        for (let i = 0; i < n; i++) {
          const A = q() * TAU,
            d = Math.sqrt(q()),
            X = x + (cx + Math.cos(A) * d * rx) * h,
            Y = y + (cy + Math.sin(A) * d * ry) * h - pass * 0.02 * h;
          if (pass && Math.sin(A) * d > 0.4 - pass * 0.3) continue;
          g.fillStyle = tone(
            a * (pass === 0 ? 0.74 : pass === 1 ? 0.92 : 1.12) + q() * 0.05,
            green ? summer[pass === 2 ? 1 : 0] : pass === 2 ? leaves[k === 2 ? 0 : k === 0 ? 1 : 3] : leaves[k],
          );
          g.beginPath();
          g.ellipse(X, Y, h * 0.018 + q() * h * 0.012, h * 0.011 + q() * h * 0.008, q() * 3, 0, TAU);
          g.fill();
        }
      }
  };

  /** Dry grass from `a` to `b`, growing out of the ground line `fy`. */
  const blade = (g: Pen, a: number, b: number, fy: (x: number) => number, k: number, seed: number) => {
    const q = seeded(seed);
    for (let x = a; x < b; x += 1.5 + q() * 2.4) {
      const y = fy(x) + 0.8,
        h = (3 + q() * 7) * k,
        l = (q() - 0.45) * 5;
      g.strokeStyle = tone((light ? 0.4 : 0.34) + q() * 0.2, q() < 0.5 ? moss : [190, 158, 92]);
      g.lineWidth = 0.6;
      g.beginPath();
      g.moveTo(x, y);
      g.quadraticCurveTo(x + l * 0.2, y - h * 0.6, x + l, y - h);
      g.stroke();
    }
  };

  /** A goose far off, flying left; `f` is where its wings are in the beat. */
  const goose = (g: Pen, x: number, y: number, s: number, f: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.fillStyle = tone(light ? 0.6 : 0.5, light ? [84, 70, 72] : [190, 176, 176]);
    g.beginPath();
    g.moveTo(-9, -0.6);
    g.quadraticCurveTo(-5, -1.6, -2, -1.3);
    g.quadraticCurveTo(3, -1.6, 6, 0.6);
    g.quadraticCurveTo(1, 2, -3, 0.6);
    g.quadraticCurveTo(-6, 0.2, -9, 0.3);
    g.fill();
    g.beginPath();
    g.moveTo(-2.4, -0.6);
    g.quadraticCurveTo(0, -3 - f * 4, 3.4, -3.4 - f * 6);
    g.quadraticCurveTo(3.4, -1.6 - f * 3, 1.8, -0.2);
    g.fill();
    g.beginPath();
    g.moveTo(-1, 0.2);
    g.quadraticCurveTo(1, 2 - f * 2.4, 1.4, 4 - f * 6);
    g.quadraticCurveTo(2.6, 1.6 - f * 2, 1.8, 0);
    g.fill();
    g.restore();
  };

  return { hedgehog, tree, blade, goose };
}
