import { branches, type Pt } from "../branches";
import { TAU, seeded, type Look, type Pen, type Rand, type Rgb } from "../look";
import { winterInks } from "./inks";

/** What stands on the bank, and who is out on the ice. */
export function shore(look: Look) {
  const { light, tone } = look;
  const { ice: ICE, snow: SN } = winterInks(look);
  const { limb, twigs } = branches(look);

  /** A birch: pale bark with dark marks, and thin hanging twigs. */
  const birch = (g: Pen, rnd: Rand, x: number, y: number, h: number, w: number, lean: number) => {
    const P: Pt[] = [];
    for (let i = 0; i <= 4; i++) P.push([x + lean * (i / 4) ** 1.6 * h + (rnd() - 0.5) * 2.4, y - (h * i) / 4]);
    const tw = tone(light ? 0.46 : 0.4, light ? [84, 74, 86] : [176, 180, 200]);
    const S = limb(g, P, w, w * 0.32, light ? "#f3f4f7" : tone(0.7, [214, 220, 232]), rnd);
    twigs(g, S, rnd, tw, 13, h * 0.36, 1.5, 0.34, 3);
    limb(g, P, w, w * 0.32, light ? "#f6f7fa" : tone(0.68, [214, 220, 232]), rnd);
    const n = S.length;
    g.strokeStyle = light ? tone(0.5) : tone(0.34);
    g.lineWidth = 0.6;
    g.beginPath();
    S.forEach(([a, b], i) => g.lineTo(a + (w * (1 - (0.68 * i) / n)) / 2, b));
    g.stroke();
    for (let i = 2; i < n - 2; i++) {
      const [a, b] = S[i],
        W2 = (w * (1 - (0.68 * i) / n)) / 2;
      if (rnd() < 0.6) {
        const l = W2 * (0.5 + rnd() * 1.2),
          s = rnd() < 0.5 ? -1 : 1;
        g.strokeStyle = light ? tone(0.78, [52, 48, 60]) : tone(0.16);
        g.lineWidth = 0.5 + rnd() * 0.9;
        g.beginPath();
        g.moveTo(a + s * W2, b);
        g.lineTo(a + s * (W2 - l), b + (rnd() - 0.5) * 0.8);
        g.stroke();
      }
    }
  };

  /** A fox sitting in profile, 34 high at scale 1. `t` sways its tail. */
  const fox = (g: Pen, x: number, y: number, s: number, t = 0) => {
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    const FX = light ? [204, 112, 52] : [214, 130, 74],
      F = tone(0.86, FX),
      D = tone(0.8, light ? [92, 52, 38] : [92, 56, 44]),
      C = light ? "#fff6ec" : tone(0.86, [246, 232, 216]),
      sh = tone(0.66, FX);
    g.save();
    g.translate(11, -3);
    g.rotate(Math.sin(t) * 0.05);
    g.fillStyle = F;
    g.beginPath();
    g.moveTo(-3, 3);
    g.bezierCurveTo(6, 6, 18, 3, 20, -7);
    g.bezierCurveTo(21, -13, 17, -17, 13.6, -19);
    g.bezierCurveTo(14, -14, 10, -12, 8, -9);
    g.bezierCurveTo(5, -5, 2, -4, -3, -3);
    g.fill();
    g.fillStyle = C;
    g.beginPath();
    g.moveTo(13.6, -19);
    g.bezierCurveTo(17, -17, 20.6, -13.4, 20.2, -8.4);
    g.lineTo(17.6, -10.4);
    g.lineTo(15.8, -8.6);
    g.lineTo(13.6, -11);
    g.lineTo(11.4, -10.4);
    g.bezierCurveTo(13, -13, 13.8, -15, 13.6, -19);
    g.fill();
    g.restore();
    g.fillStyle = F;
    g.beginPath();
    g.moveTo(-5, -20);
    g.bezierCurveTo(-8, -14, -7.4, -6, -6.6, 0);
    g.lineTo(11, 0);
    g.bezierCurveTo(15, -2, 14.4, -10, 8.6, -14.6);
    g.bezierCurveTo(5.4, -17, 4, -19, 3.4, -22);
    g.fill();
    g.fillStyle = C;
    g.beginPath();
    g.moveTo(-5.4, -20);
    g.bezierCurveTo(-8.4, -15, -7.8, -10, -6.4, -6);
    g.bezierCurveTo(-3.6, -9, -2.4, -14, -2, -19);
    g.fill();
    g.fillStyle = D;
    g.beginPath();
    g.moveTo(-6.8, -6.4);
    g.lineTo(-6.8, 0);
    g.lineTo(-3.4, 0);
    g.lineTo(-3.6, -7);
    g.fill();
    g.beginPath();
    g.moveTo(-2.4, -6);
    g.lineTo(-2.4, 0);
    g.lineTo(0.8, 0);
    g.lineTo(0.4, -6.6);
    g.fill();
    g.strokeStyle = sh;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(3, 0);
    g.bezierCurveTo(1.4, -7, 6, -10.4, 10, -8.4);
    g.stroke();
    g.fillStyle = F;
    g.beginPath();
    g.moveTo(-15, -22.6);
    g.bezierCurveTo(-11.4, -24, -9.4, -26.4, -7.4, -28.4);
    g.lineTo(-7.2, -34.6);
    g.lineTo(-3, -30);
    g.lineTo(-0.2, -30);
    g.lineTo(3.2, -34.2);
    g.lineTo(4.4, -27.6);
    g.bezierCurveTo(5.6, -23, 3, -18.6, -1.6, -18.2);
    g.bezierCurveTo(-6, -18, -11, -20, -15, -22.6);
    g.fill();
    g.fillStyle = D;
    g.beginPath();
    g.moveTo(-7.2, -34.6);
    g.lineTo(-7.3, -31.6);
    g.lineTo(-5, -32.2);
    g.fill();
    g.beginPath();
    g.moveTo(3.2, -34.2);
    g.lineTo(1.2, -31.7);
    g.lineTo(3.7, -31.4);
    g.fill();
    g.fillStyle = C;
    g.beginPath();
    g.moveTo(-14.6, -22.4);
    g.bezierCurveTo(-9.6, -23, -6.6, -23.4, -3.6, -22);
    g.lineTo(-1.4, -23);
    g.bezierCurveTo(-1, -20.4, -2, -18.4, -3.4, -18.3);
    g.bezierCurveTo(-7.4, -18.6, -11, -20.2, -14.6, -22.4);
    g.fill();
    g.fillStyle = "#2a2430";
    g.beginPath();
    g.arc(-14.6, -22.7, 1, 0, TAU);
    g.arc(-6.4, -25, 0.8, 0, TAU);
    g.fill();
    g.restore();
  };

  /** A skater leaning into the turn, in a coat of colour `k`. `ph` is the swing of the free leg and the scarf. */
  const skater = (g: Pen, x: number, y: number, s: number, dir: number, k: Rgb, ph: number) => {
    g.save();
    g.translate(x, y);
    g.scale(s * dir, s);
    g.rotate(0.12);
    const b = tone(light ? 0.62 : 0.72, light ? [52, 64, 96] : [150, 168, 206]);
    g.strokeStyle = b;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(0, -6);
    g.lineTo(1.6, -3);
    g.lineTo(0.6, 0);
    g.moveTo(0, -6);
    g.lineTo(-3.4, -3.6);
    g.lineTo(-7 - ph, -3 + ph);
    g.stroke();
    g.fillStyle = tone(0.85, k);
    g.beginPath();
    g.moveTo(-1.8, -5.4);
    g.lineTo(0.9, -11.6);
    g.lineTo(3.2, -11);
    g.lineTo(1.9, -5.2);
    g.fill();
    g.strokeStyle = tone(0.85, k);
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(2, -10.6);
    g.lineTo(5, -8.4);
    g.moveTo(1.6, -10.6);
    g.lineTo(-2.6, -9.4);
    g.stroke();
    g.fillStyle = tone(light ? 0.4 : 0.8, [214, 168, 140]);
    g.beginPath();
    g.arc(3.1, -13.2, 1.6, 0, TAU);
    g.fill();
    g.fillStyle = tone(0.85, k);
    g.beginPath();
    g.arc(2.8, -13.9, 1.7, Math.PI * 0.9, TAU * 0.98);
    g.fill();
    g.strokeStyle = tone(0.9, light ? [196, 142, 44] : [236, 196, 120]);
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(2, -11.6);
    g.quadraticCurveTo(-1.4, -12.6 - ph * 0.5, -4, -11.4 + ph * 0.4);
    g.stroke();
    g.strokeStyle = b;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(-1, 0.8);
    g.lineTo(2.6, 0.8);
    g.stroke();
    g.restore();
  };

  /** Reeds along a bank whose height is `y`, some with a snowy head. */
  const reeds = (g: Pen, seed: number, x0: number, x1: number, y: (x: number) => number, n: number, h: number) => {
    const q = seeded(seed);
    for (let i = 0; i < n; i++) {
      const x = x0 + q() * (x1 - x0),
        H2 = h * (0.5 + q() * 0.6),
        l = (q() - 0.4) * 7,
        k = tone(light ? 0.42 : 0.4, light ? [142, 120, 96] : [186, 170, 150]);
      g.strokeStyle = k;
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(x, y(x));
      g.quadraticCurveTo(x + l * 0.2, y(x) - H2 * 0.6, x + l, y(x) - H2);
      g.stroke();
      if (q() < 0.5) {
        g.save();
        g.translate(x + l, y(x) - H2);
        g.rotate(l * 0.04);
        g.fillStyle = tone(light ? 0.62 : 0.5, light ? [128, 92, 68] : [170, 132, 104]);
        g.beginPath();
        g.roundRect(-1.1, 0, 2.2, 7, 1.1);
        g.fill();
        g.fillStyle = light ? "#fff" : tone(0.85, SN);
        g.strokeStyle = tone(0.24, ICE);
        g.lineWidth = 0.4;
        g.beginPath();
        g.ellipse(0, 0.3, 1.6, 1.3, 0, 0, TAU);
        g.fill();
        if (light) g.stroke();
        g.restore();
      }
    }
  };

  return { birch, fox, skater, reeds };
}
