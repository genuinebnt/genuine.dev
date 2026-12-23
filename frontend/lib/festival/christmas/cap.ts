import { TAU, seeded, type Look, type Pen } from "../look";
import { snowInks } from "../snow";

/** A point on the curve from `a` to `b` that bends towards `c`. */
const bend = (a: number[], c: number[], b: number[], t: number) => [0, 1].map((k) => (1 - t) ** 2 * a[k] + 2 * t * (1 - t) * c[k] + t * t * b[k]);

/** Father Christmas's cap, worn by a round head: red felt that falls over to the right, a brim of white wool and a bobble. */
export function santaCap(look: Look) {
  const { light, tone } = look;
  const { snowEdge } = snowInks(look);
  const felt = light ? "#c8313d" : tone(0.96, [206, 62, 70]);
  const shade = light ? "#9f2230" : tone(0.96, [150, 38, 48]);
  const shine = light ? "rgba(255,206,200,.5)" : "rgba(255,196,190,.3)";
  const wool = light ? "#ffffff" : tone(0.94, [238, 243, 250]);
  const rim = light ? `rgba(${snowEdge},.9)` : tone(0.8, [104, 122, 148]);
  const tuft = light ? tone(1, [206, 219, 235]) : tone(0.7, [196, 208, 228]);

  /** Wool: soft balls close together, shaded along the bottom, with a fine edge and short hairs standing off it. */
  const woolly = (g: Pen, balls: number[][], q: () => number) => {
    const heap = (dx: number, dy: number, more: number) => {
      g.beginPath();
      for (const [x, y, r] of balls) {
        g.moveTo(x + dx + r + more, y + dy);
        g.arc(x + dx, y + dy, r + more, 0, TAU);
      }
    };
    heap(0, 0, 0.22);
    g.fillStyle = rim;
    g.fill();
    heap(0, 0, 0);
    g.fillStyle = tuft;
    g.fill();
    g.save();
    g.clip();
    heap(-0.25, -0.75, -0.05);
    g.fillStyle = wool;
    g.fill();
    g.restore();
    g.lineCap = "round";
    for (const [x, y, r] of balls)
      for (let i = 0; i < 3; i++) {
        const a = q() * TAU;
        const from = r * (0.2 + q() * 0.7);
        const lower = Math.sin(a) > 0;
        g.strokeStyle = from > r * 0.7 ? wool : tuft;
        g.lineWidth = 0.28;
        g.globalAlpha = lower ? 0.85 : 0.5;
        g.beginPath();
        g.moveTo(x + Math.cos(a) * from, y + Math.sin(a) * from);
        g.quadraticCurveTo(x + Math.cos(a + 0.3) * (from + 0.6), y + Math.sin(a + 0.3) * (from + 0.6), x + Math.cos(a + 0.15) * (from + 1.1), y + Math.sin(a + 0.15) * (from + 1.1));
        g.stroke();
      }
    g.globalAlpha = 1;
  };

  /** Drawn for a head 34 wide with its middle at 0, 0. */
  return (g: Pen) => {
    const q = seeded(12);
    // The crown rises from the brim, and past its top the end hangs down beside the head.
    g.beginPath();
    g.moveTo(-14.4, -10);
    g.bezierCurveTo(-13, -18.6, -7, -26, 1.6, -26.6);
    g.bezierCurveTo(11.4, -27.2, 21.4, -21.4, 23.2, -8);
    g.lineTo(20.8, -7.6);
    g.bezierCurveTo(19.8, -12.2, 17.6, -14.6, 14.2, -15.4);
    g.quadraticCurveTo(14.6, -13, 14.2, -10);
    g.quadraticCurveTo(0, -17, -14.4, -10);
    g.closePath();
    g.fillStyle = felt;
    g.fill();
    g.save();
    g.clip();
    // Where the end folds over, the felt under it lies in its shadow.
    g.fillStyle = shade;
    g.beginPath();
    g.moveTo(3.4, -21.8);
    g.bezierCurveTo(9.6, -22, 14.6, -19.4, 17.4, -14);
    g.lineTo(14.6, -9);
    g.lineTo(11.6, -11);
    g.bezierCurveTo(11.8, -15.6, 9, -19.6, 3.4, -21.8);
    g.fill();
    g.strokeStyle = shade;
    g.lineCap = "round";
    for (const [x0, y0, cx, cy, x, y, width] of [
      [-3.4, -14, -4.2, -17.4, -2.2, -20.4, 0.55],
      [2.6, -14.4, 3, -16.8, 1.6, -18.8, 0.45],
      [21.6, -8, 21, -14.4, 16.4, -19.2, 0.5],
    ]) {
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(x0, y0);
      g.quadraticCurveTo(cx, cy, x, y);
      g.stroke();
    }
    g.strokeStyle = shine;
    g.lineWidth = 0.7;
    g.beginPath();
    g.moveTo(-11.2, -15.4);
    g.bezierCurveTo(-9.2, -20.4, -4.6, -24.4, 1.4, -25.2);
    g.stroke();
    g.restore();

    woolly(
      g,
      Array.from({ length: 17 }, (_, i) => {
        const [x, y] = bend([-15, -8.8], [0, -16.6], [15, -8.8], i / 16);
        return [x, y + (q() - 0.5) * 0.6, 2.35 + q() * 0.5];
      }),
      q,
    );
    woolly(g, [[22, -5.4, 3], ...Array.from({ length: 10 }, (_, i) => [22 + Math.cos((i / 10) * TAU) * 2.1, -5.4 + Math.sin((i / 10) * TAU) * 2.1, 1.35 + q() * 0.4])], q);
  };
}
