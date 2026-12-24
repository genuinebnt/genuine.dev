import { ownOf } from "../../themeOptions";
import { TAU, glow, seeded, type Look, type Pen } from "../look";
import { EVENING_LAMP } from "../twilight";
import { halloweenInks } from "./inks";

/** Half its height, how many ribs on each side, how it leans, and how large a leaf it has. */
type Shape = { H?: number; n?: number; seed?: number; lean?: number; leaf?: number };
type Rib = { cx: number; w: number; h: number; y: number; p: number };

export function pumpkins(look: Look) {
  const { light } = look;
  const { skin: O, stem: ST } = halloweenInks(look);

  /** A pumpkin standing on x, `base`: overlapping ribs in a few soft tones, fine lines from stem to foot, no outlines. */
  const pumpkin = (g: Pen, x: number, base: number, S: number, { H = 15.4, n = 4, seed = 1, lean = 0, leaf: lf = 0 }: Shape) => {
    const R = 20,
      rn = seeded(seed);
    g.fillStyle = light ? "rgba(70,64,84,.16)" : "rgba(0,0,0,.42)";
    g.beginPath();
    g.ellipse(x + 2 * S, base - 0.4, R * 1.02 * S, 2.1 * S, 0, 0, TAU);
    g.fill();
    g.save();
    g.translate(x, base - H * S);
    g.rotate(lean);
    g.scale(S, S);

    // the far ribs, just their tops

    for (const [u, w] of [
      [-0.42, 6],
      [0.42, 6],
      [0, 6.4],
    ]) {
      g.fillStyle = O[0];
      g.beginPath();
      g.ellipse(u * R, -H * 0.7, w, H * 0.33, 0, 0, TAU);
      g.fill();
    }
    const ribs: Rib[] = [];
    for (let i = n; i >= 0; i--)
      for (const m of i ? [1, -1] : [1]) {
        const p = (i / n) * 1.17 * m,
          j = i && i < n ? (rn() - 0.5) * 0.05 : 0;
        ribs.push({
          cx: Math.sin(p + j) * R * 0.79,
          w: R * (0.12 + 0.25 * Math.cos(p)),
          h: H * (0.8 + 0.2 * Math.cos(p)),
          y: H * (0.0 + 0.03 * (1 - Math.cos(p))),
          p,
        });
      }
    const path = (r: Rib) => {
      const { cx, w, h, y, p } = r,
        t = -Math.sin(p) * w * 0.55,
        k = 0.62;
      g.beginPath();
      g.moveTo(cx + t, y - h);
      g.bezierCurveTo(cx + t * 0.4 + w * k, y - h * 1.02, cx + w * 1.06, y - h * 0.52, cx + w, y + h * 0.04);
      g.bezierCurveTo(cx + w * 0.97, y + h * 0.62, cx + w * 0.52 + t * 0.3, y + h, cx + t * 0.5, y + h);
      g.bezierCurveTo(cx - w * 0.52 + t * 0.3, y + h, cx - w * 0.97, y + h * 0.62, cx - w, y + h * 0.04);
      g.bezierCurveTo(cx - w * 1.06, y - h * 0.52, cx + t * 0.4 - w * k, y - h * 1.02, cx + t, y - h);
      g.closePath();
    };
    for (const r of ribs) {
      const { cx, w, h, y, p } = r,
        far = (p + 1.17) / 2.34,
        mix = (a: string, b: string, u: number) => {
          const q = (v: string) => v.match(/\d+/g)!.map(Number),
            A = q(a),
            B = q(b);
          return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * u))})`;
        };
      path(r);
      const shade = g.createLinearGradient(cx - w, 0, cx + w, 0),
        L = mix(O[3], O[1], Math.max(0, far * 1.05 - 0.02)),
        M = mix(O[2], O[1], far * 0.9);
      shade.addColorStop(0, mix(M, O[0], 0.42));
      shade.addColorStop(0.12, M);
      shade.addColorStop(0.36, L);
      shade.addColorStop(0.66, M);
      shade.addColorStop(1, mix(O[1], O[0], 0.55 + far * 0.35));
      g.fillStyle = shade;
      g.fill();
      g.save();
      path(r);
      g.clip();
      const v = g.createLinearGradient(0, y - h, 0, y + h),
        D = O[0].match(/\d+/g)!.join();
      v.addColorStop(0, `rgba(${D},.5)`);
      v.addColorStop(0.2, `rgba(${D},0)`);
      v.addColorStop(0.62, `rgba(${D},0)`);
      v.addColorStop(1, `rgba(${D},.75)`);
      g.fillStyle = v;
      g.fillRect(cx - w * 1.2, y - h * 1.1, w * 2.4, h * 2.2);

      // fine lines along the rib, broken here and there

      for (let k = -4; k <= 4; k++) {
        const s = k / 4.7,
          t = -Math.sin(p) * w * 0.55,
          at = (u: number): [number, number] => {
            const e = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 2.5));
            return [cx + t * (1 - (u + 1) * 0.35) * (1 - e) + s * w * e, y + u * h];
          };
        let u = -0.93 + rn() * 0.2;
        while (u < 0.9) {
          const len = 0.12 + rn() * 0.5,
            z = Math.min(0.94, u + len);
          g.strokeStyle = k < 0 && rn() < 0.6 ? O[3] : O[0];
          g.globalAlpha = 0.16 + rn() * 0.26;
          g.lineWidth = 0.2 + rn() * 0.16;
          g.beginPath();
          for (let q = u; q <= z; q += 0.06) g.lineTo(...at(q));
          g.stroke();
          u = z + 0.05 + rn() * 0.24;
        }
      }
      for (let k = 0; k < 5; k++) {
        g.globalAlpha = 0.4;
        g.fillStyle = O[3];
        g.beginPath();
        g.arc(cx + (rn() - 0.5) * w * 1.5, y + (rn() - 0.5) * h * 1.5, 0.14 + rn() * 0.16, 0, TAU);
        g.fill();
      }
      g.restore();
      g.globalAlpha = 1;
    }

    // moonlight on the left shoulder
    g.strokeStyle = O[3];
    g.lineWidth = 0.5;
    g.globalAlpha = 0.6;
    g.beginPath();
    const r0 = ribs[1];
    g.moveTo(r0.cx - r0.w * 0.98, -H * 0.1);
    g.bezierCurveTo(r0.cx - r0.w * 1.02, -H * 0.46, r0.cx - r0.w * 0.5, -H * 0.74, r0.cx + r0.w * 0.2, -H * 0.84);
    g.stroke();
    g.globalAlpha = 1;

    // stem: flared foot, a bend, a cut end

    const stem = () => {
      g.beginPath();
      g.moveTo(-5, -H + 1.3);
      g.bezierCurveTo(-3.2, -H - 0.4, -2.1, -H - 2.2, -1.9, -H - 4.6);
      g.bezierCurveTo(-1.7, -H - 7, -0.4, -H - 8.8, 2.6, -H - 9.8);
      g.lineTo(4.3, -H - 7.6);
      g.bezierCurveTo(2.2, -H - 6.8, 1.4, -H - 5.4, 1.6, -H - 3.4);
      g.bezierCurveTo(1.9, -H - 1.2, 3.2, -H + 0.2, 5.2, -H + 1);
      g.bezierCurveTo(3.4, -H + 0.9, 2.6, -H + 2.5, 1.4, -H + 2.4);
      g.bezierCurveTo(0.4, -H + 2.2, -0.4, -H + 3.1, -1.5, -H + 2.6);
      g.bezierCurveTo(-2.6, -H + 2.2, -3.4, -H + 1.1, -5, -H + 1.3);
      g.closePath();
    };
    stem();
    const sg = g.createLinearGradient(-3, 0, 3.6, 0);
    sg.addColorStop(0, ST[2]);
    sg.addColorStop(0.45, ST[1]);
    sg.addColorStop(1, ST[0]);
    g.fillStyle = sg;
    g.fill();
    g.save();
    stem();
    g.clip();
    for (let k = 0; k < 6; k++) {
      const o = (k - 2.4) * 0.62;
      g.strokeStyle = k % 2 ? ST[0] : ST[2];
      g.globalAlpha = 0.7;
      g.lineWidth = 0.3;
      g.beginPath();
      g.moveTo(o * 2.4, -H + 2.6);
      g.bezierCurveTo(o * 1.1, -H - 0.6, o * 0.8 - 0.2, -H - 3, o * 0.8, -H - 4.8);
      g.bezierCurveTo(o * 0.7 + 0.2, -H - 6.8, 1.4 + o * 0.5, -H - 8.2, 3.6, -H - 8.9 + o * 0.5);
      g.stroke();
    }
    g.restore();
    g.fillStyle = ST[2];
    g.beginPath();
    g.ellipse(3.5, -H - 8.7, 1.4, 0.62, 0.9, 0, TAU);
    g.fill();

    // a tendril, and a leaf with its veins

    g.strokeStyle = ST[1];
    g.lineWidth = 0.42;
    g.beginPath();
    g.moveTo(-1.8, -H - 1.4);
    g.bezierCurveTo(-6, -H - 6, -11, -H - 4.4, -10.6, -H - 1.4);
    g.bezierCurveTo(-10.3, -H + 0.6, -7.6, -H + 0.2, -7.9, -H - 1.5);
    g.bezierCurveTo(-8.3, -H - 3.3, -12.4, -H - 3.4, -14.6, -H - 0.4);
    g.bezierCurveTo(-15.6, -H + 1, -15.2, -H + 2.6, -14, -H + 2.8);
    g.stroke();
    if (lf) {
      g.save();
      g.translate(2, -H - 0.8);
      g.rotate(0.12);
      g.scale(lf, lf);
      const outline = () => {
        g.beginPath();
        g.moveTo(0, 0);
        g.bezierCurveTo(1, -3.4, 3.4, -4.8, 5, -4.2);
        g.bezierCurveTo(5.8, -6.4, 8.4, -6.6, 9.6, -4.8);
        g.bezierCurveTo(11.8, -5.2, 13.6, -3.4, 14.6, -0.6);
        g.bezierCurveTo(13, -0.4, 12.4, 0.8, 12.2, 2);
        g.bezierCurveTo(10.4, 1.4, 9, 2.4, 8, 4.2);
        g.bezierCurveTo(6.6, 3, 5, 3.2, 3.4, 4);
        g.bezierCurveTo(3, 2, 1.4, 1.2, 0, 0);
        g.closePath();
      };
      outline();
      const shade = g.createLinearGradient(0, -5, 3, 5);
      shade.addColorStop(0, ST[2]);
      shade.addColorStop(0.55, ST[1]);
      shade.addColorStop(1, ST[0]);
      g.fillStyle = shade;
      g.fill();
      g.strokeStyle = ST[2];
      g.lineWidth = 0.28;
      g.globalAlpha = 0.85;
      g.beginPath();
      g.moveTo(0, 0);
      g.quadraticCurveTo(6, -1.8, 14, -0.7);
      for (const [a, b, d, e] of [
        [2.6, -0.7, 5, -3.8],
        [5.4, -1.2, 9.2, -4.4],
        [8.6, -1.3, 12.2, -3.4],
        [3, -0.7, 3.8, 3],
        [6, -1.2, 8, 3.4],
        [9, -1.2, 11.6, 1.4],
      ]) {
        g.moveTo(a, b);
        g.quadraticCurveTo((a + d) / 2 + 0.4, (b + e) / 2, d, e);
      }
      g.stroke();
      g.restore();
    }
    g.restore();
  };
  /** The usual cut smile, about 0, 0: two eyes, a nose, and a grin with four teeth. */
  const smile = (g: Path2D) => {
    const x = 0,
      y = 0;
    for (const m of [-1, 1]) {
      const X = x + m * 5.8;
      g.moveTo(X - m * 2.9, y - 1);
      g.lineTo(X + m * 0.3, y - 6.2);
      g.lineTo(X + m * 3.5, y - 1.5);
      g.quadraticCurveTo(X, y - 0.4, X - m * 2.9, y - 1);
      g.closePath();
    }
    g.moveTo(x - 1.5, y + 1.6);
    g.lineTo(x, y - 1);
    g.lineTo(x + 1.5, y + 1.6);
    g.closePath();
    g.moveTo(x - 11, y + 1.6);
    g.quadraticCurveTo(x - 8.6, y + 4, x - 6.4, y + 4.7);
    g.lineTo(x - 5.9, y + 6.8);
    g.lineTo(x - 3.4, y + 7.1);
    g.lineTo(x - 3.2, y + 5.4);
    g.quadraticCurveTo(x, y + 5.8, x + 3.2, y + 5.4);
    g.lineTo(x + 3.4, y + 7.1);
    g.lineTo(x + 5.9, y + 6.8);
    g.lineTo(x + 6.4, y + 4.7);
    g.quadraticCurveTo(x + 8.6, y + 4, x + 11, y + 1.6);
    g.quadraticCurveTo(x + 9.4, y + 7.6, x + 5, y + 10);
    g.lineTo(x + 1.7, y + 10.7);
    g.lineTo(x + 1.5, y + 8.9);
    g.lineTo(x - 1.5, y + 8.9);
    g.lineTo(x - 1.7, y + 10.7);
    g.lineTo(x - 5, y + 10);
    g.quadraticCurveTo(x - 9.4, y + 7.6, x - 11, y + 1.6);
    g.closePath();
  };

  /** Slanted eyes and a wide mouth with teeth like a saw's. */
  const SCARY =
    "M-11.4 -7.4 L-2.2 -2.2 Q-5.6 0.6 -9 -1.4 Z M11.4 -7.4 L2.2 -2.2 Q5.6 0.6 9 -1.4 Z M0 -1.4 L-1.7 2 L0 1.2 L1.7 2 Z M-12 1.6 L-9.2 4.4 L-7.4 2.8 L-5.2 6 L-3 3.8 L0 6.8 L3 3.8 L5.2 6 L7.4 2.8 L9.2 4.4 L12 1.6 Q9.6 9 5.6 11 L4.4 8.4 L2 11.6 L0 9 L-2 11.6 L-4.4 8.4 L-5.6 11 Q-9.6 9 -12 1.6 Z";
  /** Two more friendly ones, for pumpkins that stand together: round eyes over a laugh, and eyes shut with glee. */
  const LAUGH = "M-7.8-3.8a2.3 2.6 0 1 0 4.6 0a2.3 2.6 0 1 0-4.6 0M3.2-3.8a2.3 2.6 0 1 0 4.6 0a2.3 2.6 0 1 0-4.6 0M-10 1.6Q-5 3.8-2 4V6.4H1.6V4Q5 3.8 10 1.6Q8 10.4 0 10.4T-10 1.6Z";
  const GLEE = "M-9-1.6Q-5.8-7.6-2.6-1.6Q-5.8-4.2-9-1.6ZM2.6-1.6Q5.8-7.6 9-1.6Q5.8-4.2 2.6-1.6ZM-1.4 1.4L0-.8L1.4 1.4ZM-10.6 2Q0 7 10.6 2Q8.6 8 3.6 9.2V7H-.2V9.8Q-8 9.4-10.6 2Z";
  const usual = new Path2D();
  smile(usual);
  const cuts = ownOf("halloween", look).mood === "scary" ? [new Path2D(SCARY)] : [usual, new Path2D(LAUGH), new Path2D(GLEE)];
  /** That face on a pumpkin `S` large whose middle is at x, y. The light inside, once it is `on`, burns at `strength`. */
  const face = (g: Pen, x: number, y: number, S: number, strength: number, on = !light, kind = 0) => {
    const cut = cuts[kind % cuts.length];
    if (on) glow(g, x, y + 3 * S, 17 * S, light ? EVENING_LAMP : [255, 170, 80], (light ? 0.6 : 0.42) * strength);
    g.save();
    g.translate(x, y);
    g.scale(S, S);
    g.fillStyle = O[0];
    g.fill(cut);
    const lit = g.createRadialGradient(0, 5, 1, 0, 3, 15);
    lit.addColorStop(0, on ? `rgba(255,240,${light ? 170 : 204},${strength})` : light ? "rgb(150,80,40)" : "rgb(52,26,16)");
    lit.addColorStop(1, on ? `rgba(${light ? "255,190,84" : "240,158,78"},${strength})` : light ? "rgb(112,54,28)" : "rgb(38,19,13)");
    g.fillStyle = lit;
    g.fill(cut);
    // The thickness of the shell, seen along one side of each opening.
    g.clip(cut);
    g.globalAlpha = 0.85;
    g.strokeStyle = O[0];
    g.lineWidth = 0.9;
    g.translate(-0.18, -0.24);
    g.stroke(cut);
    g.restore();
  };
  return { pumpkin, face };
}
