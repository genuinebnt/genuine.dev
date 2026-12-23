import { TAU, type Look, type Pen, type Rand } from "../look";
import { halloweenInks } from "./inks";

/** The bats, and the spider with its web. */
export function bats(look: Look) {
  const { light, tone } = look;
  const { lamp } = halloweenInks(look);
  const wing = light ? tone(0.6) : tone(0.085);
  const bone = light ? tone(0.4) : tone(0.27);
  const fur = light ? tone(0.74) : tone(0.03);
  const edgeB = light ? tone(0.5) : tone(0.36);

  /** A bat far off: a shape and little more. */
  const bat = (g: Pen, x: number, y: number, r: number, flap: number, rot: number, col: string) => {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.fillStyle = col;
    const f = flap * r * 0.55;
    g.beginPath();
    g.moveTo(0, -r * 0.16);
    for (const s of [1, -1]) {
      g.moveTo(0, -r * 0.16);
      g.quadraticCurveTo(s * r * 0.35, -r * 0.34 - f * 0.5, s * r * 0.62, -r * 0.42 - f);
      g.quadraticCurveTo(s * r * 1.15, -r * 0.38 - f * 0.9, s * r * 1.5, r * 0.06 - f * 0.2);
      g.quadraticCurveTo(s * r * 1.22, -r * 0.08 - f * 0.3, s * r * 1.02, r * 0.2 - f * 0.1);
      g.quadraticCurveTo(s * r * 0.8, -r * 0.02 - f * 0.2, s * r * 0.55, r * 0.26);
      g.quadraticCurveTo(s * r * 0.36, r * 0.08, s * r * 0.14, r * 0.34);
      g.lineTo(0, r * 0.44);
    }
    g.fill();
    g.beginPath();
    g.ellipse(0, 0, r * 0.17, r * 0.36, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.moveTo(-r * 0.15, -r * 0.22);
    g.lineTo(-r * 0.13, -r * 0.5);
    g.lineTo(0, -r * 0.34);
    g.lineTo(r * 0.13, -r * 0.5);
    g.lineTo(r * 0.15, -r * 0.22);
    g.fill();
    if (r > 7) {
      g.strokeStyle = light ? tone(0.28) : tone(0.2);
      g.lineWidth = 0.55;
      g.globalAlpha = 0.8;
      for (const s of [1, -1])
        for (const [X, Y, b] of [
          [1.02, 0.2, 0.1],
          [0.55, 0.26, 0],
        ]) {
          g.beginPath();
          g.moveTo(s * r * 0.62, -r * 0.42 - f);
          g.quadraticCurveTo(s * r * (X * 0.9 + 0.02), -r * 0.12 - f * 0.5, s * r * X, r * Y - f * b);
          g.stroke();
        }
      g.beginPath();
      g.moveTo(-r * 0.09, -r * 0.14);
      g.lineTo(-r * 0.07, -r * 0.14);
      g.moveTo(r * 0.07, -r * 0.14);
      g.lineTo(r * 0.09, -r * 0.14);
      g.stroke();
    }
    g.restore();
  };

  /** A bat close enough to see: finger bones, thin wings, big ears and two small eyes. `r` is half its span, `f` its wing beat from -1 to 1. */
  const flyer = (g: Pen, x: number, y: number, r: number, f: number, rot: number) => {
    g.save();
    g.translate(x, y - f * r * 0.07);
    g.rotate(rot);
    g.scale(r, r);
    g.lineJoin = g.lineCap = "round";
    const X = 1 - 0.16 * Math.abs(f);
    for (const m of [1, -1]) {
      const sh = [0.07, -0.09],
        wr = [0.4 * X, -0.3 - 0.2 * f],
        tip = [X, 0.02 - 0.5 * f],
        d2 = [0.78 * X, 0.3 - 0.3 * f],
        d3 = [0.47 * X, 0.33 - 0.13 * f],
        hip = [0.07, 0.2],
        P = (p: number[]): [number, number] => [m * p[0], p[1]],
        q = (c: number[], e: number[]) => g.quadraticCurveTo(...P(c), ...P(e)),
        mid = (p: number[], e: number[], k: number) => [
          (p[0] + e[0]) / 2 + (wr[0] - (p[0] + e[0]) / 2) * k,
          (p[1] + e[1]) / 2 + (wr[1] - (p[1] + e[1]) / 2) * k,
        ];
      const G = g.createLinearGradient(...P(sh), ...P(tip));
      G.addColorStop(0, fur);
      G.addColorStop(0.4, wing);
      G.addColorStop(1, wing);
      g.fillStyle = G;
      g.beginPath();
      g.moveTo(...P(sh));
      q([0.2 * X, -0.12 - 0.16 * f], wr);
      q([0.78 * X, -0.36 - 0.42 * f], tip);
      q(mid(tip, d2, 0.42), d2);
      q(mid(d2, d3, 0.42), d3);
      q(mid(d3, hip, 0.34), hip);
      g.closePath();
      g.fill();
      g.strokeStyle = bone;
      g.lineWidth = (0.55 / r) * (r > 20 ? 1.3 : 1);
      g.beginPath();
      for (const [e, k] of [
        [d2, 0.05],
        [d3, -0.03],
      ] as [number[], number][]) {
        g.moveTo(...P(wr));
        g.quadraticCurveTo(m * ((wr[0] + e[0]) / 2 + k), (wr[1] + e[1]) / 2 - 0.03, ...P(e));
      }
      g.stroke();
      g.strokeStyle = edgeB;
      g.lineWidth = (0.8 / r) * (r > 20 ? 1.3 : 1);
      g.beginPath();
      g.moveTo(...P(sh));
      q([0.2 * X, -0.12 - 0.16 * f], wr);
      q([0.78 * X, -0.36 - 0.42 * f], tip);
      g.moveTo(...P(wr));
      g.lineTo(m * (wr[0] + 0.015), wr[1] - 0.055);
      g.stroke();
    }
    g.fillStyle = fur;
    g.beginPath();
    g.moveTo(0, -0.2);
    g.bezierCurveTo(0.12, -0.18, 0.13, 0.06, 0.05, 0.25);
    g.lineTo(0.035, 0.33);
    g.lineTo(0, 0.27);
    g.lineTo(-0.035, 0.33);
    g.lineTo(-0.05, 0.25);
    g.bezierCurveTo(-0.13, 0.06, -0.12, -0.18, 0, -0.2);
    g.fill();
    g.beginPath();
    g.arc(0, -0.22, 0.088, 0, TAU);
    g.fill();
    for (const m of [1, -1]) {
      g.beginPath();
      g.moveTo(m * 0.082, -0.23);
      g.quadraticCurveTo(m * 0.13, -0.33, m * 0.105, -0.41);
      g.quadraticCurveTo(m * 0.03, -0.38, m * 0.008, -0.28);
      g.fill();
      g.fillStyle = bone;
      g.beginPath();
      g.moveTo(m * 0.077, -0.29);
      g.quadraticCurveTo(m * 0.102, -0.34, m * 0.093, -0.375);
      g.quadraticCurveTo(m * 0.05, -0.35, m * 0.04, -0.3);
      g.fill();
      g.fillStyle = light ? "#fff" : `rgb(${lamp})`;
      g.beginPath();
      g.arc(m * 0.036, -0.225, 0.0165, 0, TAU);
      g.fill();
      g.fillStyle = fur;
    }
    if (r > 20) {
      g.strokeStyle = bone;
      g.lineWidth = 0.4 / r;
      g.beginPath();
      for (let k = 0; k < 5; k++)
        for (const m of [-1, 0, 1]) {
          const y = -0.1 + k * 0.06;
          g.moveTo(m * 0.04, y);
          g.lineTo(m * 0.04 + m * 0.008, y + 0.03);
        }
      g.stroke();
    }
    g.restore();
  };

  /** A bat asleep, hanging by its feet from 0, 0 with its wings folded round it. */
  const sleeper = (g: Pen) => {
    const folded = tone(light ? 0.56 : 0.62);
    const body = tone(light ? 0.72 : 0.42);
    g.strokeStyle = folded;
    g.lineWidth = 0.9;
    g.beginPath();
    for (const m of [-1, 1]) {
      g.moveTo(m * 1.6, 0);
      g.lineTo(m * 1.4, 3);
    }
    g.stroke();
    g.fillStyle = body;
    g.beginPath();
    g.ellipse(0, 8.5, 3.4, 6.4, 0, 0, TAU);
    g.fill();
    for (const m of [-1, 1]) {
      g.fillStyle = folded;
      g.beginPath();
      g.moveTo(m * 0.4, 2.4);
      g.bezierCurveTo(m * 6.4, 3, m * 6.6, 10, m * 1.6, 17);
      g.bezierCurveTo(m * 1.4, 12, m * 0.2, 9, m * 0.4, 2.4);
      g.fill();
      g.strokeStyle = body;
      g.lineWidth = 0.45;
      g.beginPath();
      g.moveTo(m * 1.2, 3.6);
      g.quadraticCurveTo(m * 4.6, 8, m * 1.8, 15.6);
      g.stroke();
    }
    g.fillStyle = body;
    g.beginPath();
    g.arc(0, 16.4, 3, 0, TAU);
    g.fill();
    g.strokeStyle = light ? "#fff" : tone(0.9);
    g.lineWidth = 0.5;
    for (const m of [-1, 1]) {
      g.beginPath();
      g.moveTo(m * 0.7, 18);
      g.lineTo(m * 2.5, 21.8);
      g.lineTo(m * 2.9, 16.8);
      g.fill();
      g.beginPath();
      g.arc(m * 1.2, 16.4, 0.8, Math.PI, TAU);
      g.stroke();
    }
  };

  /** A web hung in a corner at x, y and spreading towards `sx`: threads sag between uneven spokes, a few are torn. Returns where spoke `i` is, `d` of the way out. */
  const web = (g: Pen, rnd: Rand, x: number, y: number, sx: number, R: number, col: string, A: number) => {
    const n = 7,
      sp = Array.from({ length: n + 1 }, (_, i) => ({
        a: ((i / n + (i && i < n ? (rnd() - 0.5) * 0.07 : 0)) * Math.PI) / 2,
        r: R * (i === 0 ? 1.12 : i === n ? 0.92 : 0.72 + rnd() * 0.38),
      }));
    const at = (i: number, d: number): [number, number] => [x + sx * Math.cos(sp[i].a) * sp[i].r * d, y + Math.sin(sp[i].a) * sp[i].r * d];
    g.strokeStyle = col;
    for (let i = 0; i <= n; i++) {
      g.globalAlpha = A;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x, y);
      const e = at(i, 1);
      g.lineTo(...e);
      g.stroke();
    }
    const rings = 11;
    for (let k = 1; k <= rings; k++) {
      const d = 0.07 + (k / rings) ** 1.18 * 0.86;
      for (let i = 0; i < n; i++) {
        if (k > 3 && rnd() < 0.09) continue;
        const p = at(i, d * (1 + (rnd() - 0.5) * 0.02)),
          q = at(i + 1, d * (1 + (rnd() - 0.5) * 0.02)),
          mx = (p[0] + q[0]) / 2,
          my = (p[1] + q[1]) / 2,
          pull = 0.16;
        g.globalAlpha = A * (0.95 - d * 0.45);
        g.lineWidth = 0.6;
        g.beginPath();
        g.moveTo(...p);
        g.quadraticCurveTo(mx + (x - mx) * pull, my + (y - my) * pull, ...q);
        g.stroke();
      }
    }
    g.globalAlpha = 1;
    return at;
  };

  /** A spider, head down. `stir` moves its legs a little. */
  const spider = (g: Pen, x: number, y: number, size = 1, stir = 0) => {
    g.save();
    g.translate(x, y);
    g.scale(size, size);
    g.lineWidth = 0.75;
    for (const m of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const a = -0.9 + i * 0.6 + Math.sin(stir * 3 + i) * 0.08;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(m * 4, Math.sin(a) * 4 - 2.6, m * (i % 3 ? 6 : 5), Math.sin(a) * 7);
        g.stroke();
      }
    g.beginPath();
    g.ellipse(0, -1.4, 2, 2.5, 0, 0, TAU);
    g.fill();
    g.beginPath();
    g.arc(0, 1.7, 1.35, 0, TAU);
    g.fill();
    g.restore();
  };
  /** A spider letting itself down `length` on a thread from x, 0. */
  const spiderOnThread = (g: Pen, x: number, length: number, ink: string, stir: number) => {
    g.strokeStyle = g.fillStyle = ink;
    g.globalAlpha = 0.55;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, length - 3);
    g.stroke();
    g.globalAlpha = 1;
    spider(g, x, length, 1, stir);
  };

  return { bat, flyer, sleeper, web, spider, spiderOnThread };
}
