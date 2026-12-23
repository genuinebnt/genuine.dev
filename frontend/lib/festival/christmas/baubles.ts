import { TAU, type Look, type Pen } from "../look";

/** What hangs in the big bough. Everything is hooked over the wood of a twig and swings from there. */
export function baubles(look: Look) {
  const { light } = look;

  /** Goes over the twig's wood at x, y0 and hooks into the ring below. */
  const wire = (c: Pen, x: number, y0: number, y1: number) => {
    c.strokeStyle = light ? "#9a7426" : "#d2ac5e";
    c.lineWidth = 0.75;
    c.beginPath();
    c.arc(x, y0, 1.7, Math.PI * 0.85, Math.PI * 2.2);
    c.quadraticCurveTo(x + 0.6, y0 + 3, x, y0 + 4.4);
    c.lineTo(x, y1);
    c.stroke();
  };

  /** A flat glass ball in three inks (base, shade, light): ring, cap with a scalloped skirt, a painted band that follows the curve, one highlight. */
  const ball = (c: Pen, x: number, y0: number, y: number, R: number, k: string[], sw: number) => {
    const gold = light ? ["#d9a53c", "#a87a22", "#f3d48a"] : ["#d9ac58", "#8f6c2e", "#f6dda0"],
      w = R * 0.3;
    c.save();
    c.translate(x, y0);
    c.rotate(sw);
    c.translate(-x, -y0);
    const top = y - R;
    wire(c, x, y0, top - R * 0.5);
    c.lineWidth = 0.85;
    c.strokeStyle = gold[0];
    c.beginPath();
    c.arc(x, top - R * 0.38, R * 0.16, 0, TAU);
    c.stroke();
    c.fillStyle = k[0];
    c.beginPath();
    c.arc(x, y, R, 0, TAU);
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = k[1];
    c.beginPath();
    c.rect(x - R * 2, y - R * 2, R * 4, R * 4);
    c.arc(x - R * 0.2, y - R * 0.2, R * 1.05, 0, TAU, true);
    c.fill();
    c.lineCap = "round";
    c.strokeStyle = "#fff6e6";
    c.globalAlpha = light ? 0.95 : 0.85;
    c.lineWidth = R * 0.055;
    for (const d of [-0.16, 0.3]) {
      c.beginPath();
      for (let i = 0; i <= 20; i++) {
        const a = (i / 20 - 0.5) * Math.PI;
        c.lineTo(x + Math.sin(a) * R, y + R * d + Math.cos(a) * R * 0.2);
      }
      c.stroke();
    }
    c.fillStyle = "#fff6e6";
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.44,
        X = x + Math.sin(a) * R,
        Y = y + R * 0.07 + Math.cos(a) * R * 0.2,
        m = Math.cos(a),
        h = R * 0.15;
      c.beginPath();
      c.moveTo(X, Y - h);
      c.lineTo(X + h * 0.72 * m, Y);
      c.lineTo(X, Y + h);
      c.lineTo(X - h * 0.72 * m, Y);
      c.fill();
    }
    c.globalAlpha = 1;
    c.restore();
    c.strokeStyle = k[2];
    c.lineWidth = R * 0.13;
    c.lineCap = "round";
    c.beginPath();
    c.arc(x, y, R * 0.74, Math.PI * 1.12, Math.PI * 1.4);
    c.stroke();
    c.beginPath();
    c.arc(x, y, R * 0.74, Math.PI * 1.5, Math.PI * 1.505);
    c.stroke();
    c.fillStyle = gold[0];
    c.beginPath();
    c.moveTo(x - w * 0.86, top - R * 0.24);
    c.lineTo(x + w * 0.86, top - R * 0.24);
    c.lineTo(x + w, top + R * 0.07);
    for (let i = 0; i < 4; i++) c.arc(x + w - w * 0.25 - i * w * 0.5, top + R * 0.07, w * 0.25, 0, Math.PI);
    c.closePath();
    c.fill();
    c.fillStyle = gold[2];
    c.fillRect(x - w * 0.6, top - R * 0.2, w * 0.3, R * 0.26);
    c.fillStyle = gold[1];
    c.fillRect(x + w * 0.4, top - R * 0.24, w * 0.46, R * 0.31);
    c.restore();
  };

  /** A brass bell, hung by its ring; `s` is its height. */
  const bell = (c: Pen, x: number, y: number, s: number, a: number) => {
    const G = light ? ["#dda83a", "#b27f20", "#f7dc96", "#8a5f14"] : ["#dcae56", "#96702c", "#f8e0a6", "#5e4517"];
    c.save();
    c.translate(x, y);
    c.rotate(a);
    c.scale(s, s);
    c.fillStyle = G[3];
    c.beginPath();
    c.arc(-a * 0.35, 0.98, 0.105, 0, TAU);
    c.fill();
    c.strokeStyle = G[0];
    c.lineWidth = 0.07;
    c.beginPath();
    c.arc(0, 0.05, 0.075, 0, TAU);
    c.stroke();
    const body = () => {
      c.beginPath();
      c.moveTo(0, 0.12);
      c.bezierCurveTo(0.3, 0.12, 0.33, 0.32, 0.34, 0.5);
      c.bezierCurveTo(0.35, 0.66, 0.4, 0.74, 0.5, 0.82);
      c.lineTo(-0.5, 0.82);
      c.bezierCurveTo(-0.4, 0.74, -0.35, 0.66, -0.34, 0.5);
      c.bezierCurveTo(-0.33, 0.32, -0.3, 0.12, 0, 0.12);
      c.closePath();
    };
    c.fillStyle = G[0];
    body();
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = G[1];
    c.beginPath();
    c.moveTo(0.1, 0.1);
    c.bezierCurveTo(0.2, 0.3, 0.16, 0.6, 0.27, 0.84);
    c.lineTo(0.6, 0.84);
    c.lineTo(0.6, 0.1);
    c.fill();
    c.strokeStyle = G[3];
    c.globalAlpha = 0.6;
    c.lineWidth = 0.03;
    for (const v of [0.6, 0.655]) {
      c.beginPath();
      c.moveTo(-0.5, v);
      c.quadraticCurveTo(0, v + 0.05, 0.5, v);
      c.stroke();
    }
    c.globalAlpha = 1;
    c.restore();
    c.strokeStyle = G[2];
    c.lineWidth = 0.06;
    c.lineCap = "round";
    c.beginPath();
    c.moveTo(-0.2, 0.27);
    c.quadraticCurveTo(-0.25, 0.38, -0.245, 0.52);
    c.stroke();
    c.fillStyle = G[0];
    c.beginPath();
    c.roundRect(-0.56, 0.79, 1.12, 0.11, 0.055);
    c.fill();
    c.fillStyle = G[1];
    c.beginPath();
    c.roundRect(0.24, 0.79, 0.32, 0.11, 0.055);
    c.fill();
    c.fillStyle = G[2];
    c.fillRect(-0.42, 0.81, 0.3, 0.025);
    c.restore();
  };

  /** A holly leaf with its scallops and points, its stem at x, y. */
  const holly = (c: Pen, x: number, y: number, l: number, a: number) => {
    c.save();
    c.translate(x, y);
    c.rotate(a);
    const P = (s: number) => {
        const o: number[][] = [],
          p = [
            [0.2, 0.2],
            [0.45, 0.27],
            [0.72, 0.2],
          ];
        let u = [0, 0];
        for (const v of [...p, [1, 0]]) {
          o.push([((u[0] + v[0]) / 2) * l, s * ((u[1] + v[1]) / 2 - 0.09) * l, v[0] * l, s * v[1] * l]);
          u = v;
        }
        return o;
      },
      side = (s: number, f: string) => {
        c.beginPath();
        c.moveTo(0, 0);
        for (const [a, b, x, y] of P(s)) c.quadraticCurveTo(a, b, x, y);
        c.closePath();
        c.fillStyle = f;
        c.fill();
      };
    side(1, light ? "#2f7a56" : "#2f7350");
    side(-1, light ? "#3f9168" : "#439068");
    c.strokeStyle = light ? "#bfe0cc" : "#8fc7a6";
    c.lineWidth = 0.4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(l * 0.94, 0);
    c.stroke();
    c.restore();
  };

  /** Two bells on red ribbons from one twig, the knot under a sprig of holly. */
  const bells = (c: Pen, x: number, y: number, q: number) => {
    const red = light ? "#c0303c" : "#cf5056";
    for (const [s, d, L, a0] of [
      [17, -1, 9, 0.3],
      [19, 1, 15, -0.2],
    ]) {
      const a = a0 + Math.sin(q + (d > 0 ? 0.7 : 0)) * 0.05,
        X = x - Math.sin(a) * L,
        Y = y + Math.cos(a) * L;
      c.strokeStyle = red;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(X, Y + s * 0.02);
      c.stroke();
      bell(c, X, Y, s, a);
    }
    holly(c, x, y + 0.5, 12, Math.PI - 0.42);
    holly(c, x, y + 0.5, 12, 0.36);
    for (const [i, j] of [
      [-1.7, 0.6],
      [1.6, 0.9],
      [0, -1.2],
    ]) {
      c.fillStyle = red;
      c.beginPath();
      c.arc(x + i, y + j, 1.75, 0, TAU);
      c.fill();
      c.fillStyle = "rgba(255,255,255,.75)";
      c.beginPath();
      c.arc(x + i - 0.55, y + j - 0.6, 0.42, 0, TAU);
      c.fill();
    }
  };

  return { ball, bells };
}
