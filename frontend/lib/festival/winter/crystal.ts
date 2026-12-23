import { TAU, smooth, type Look, type Pen } from "../look";
import { winterInks } from "./inks";

/** How far along an arm each pair of side branches grows, and how long it gets. */
const BRANCHES = [[0.34, 0.3], [0.54, 0.38], [0.74, 0.26]];

/** A snow crystal that grows from its middle: first six arms, then the branches on them. */
export function growingCrystal(look: Look) {
  const { light, tone } = look;
  const { ice, snow } = winterInks(look);

  /** Its middle at 0, 0, `R` wide each way when `p` is 1. Nothing is drawn nearer than `from`. */
  return (g: Pen, R: number, p: number, { from = 0, width = 0.9 }: { from?: number; width?: number } = {}) => {
    if (p <= 0) return;
    const out = Math.min(1, p * 1.5);
    g.save();
    g.lineCap = "round";
    g.strokeStyle = light ? tone(0.78, ice) : tone(0.86, snow);
    for (let arm = 0; arm < 6; arm++) {
      g.save();
      g.rotate((arm / 6) * TAU);
      g.lineWidth = width;
      g.beginPath();
      g.moveTo(0, -from);
      g.lineTo(0, -from - (R - from) * smooth(out));
      g.stroke();
      g.lineWidth = width * 0.72;
      g.beginPath();
      for (const [along, long] of BRANCHES) {
        const grown = smooth((p * 1.5 - along - 0.12) * 2.2) * long * R;
        const at = -from - (R - from) * along;
        if (grown < 0.3) continue;
        for (const side of [-1, 1]) {
          g.moveTo(0, at);
          g.lineTo(side * grown * 0.866, at - grown * 0.5);
        }
      }
      g.stroke();
      g.restore();
    }
    g.restore();
  };
}
