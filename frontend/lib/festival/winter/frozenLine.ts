import { around, type Drawing, type Part } from "../costume";
import { seeded, type Look, type Pen } from "../look";
import { winterInks } from "./inks";

/** A section's line that has frozen, with a flake every so often. */
export function frozenLine(look: Look, flake: (g: Pen, x: number, y: number, R: number, turn: number) => void) {
  const { light, tone } = look;
  const { ice } = winterInks(look);
  return ({ box, index }: Part): Drawing => ({
    area: around(box, 10),
    still: (g) => {
      const y = box.h / 2;
      const q = seeded(index + 19);
      const spans = Math.max(1, Math.round(box.w / 74));
      g.strokeStyle = tone(light ? 0.45 : 0.42, ice);
      g.lineWidth = 0.8;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(box.w, y);
      g.stroke();
      g.lineWidth = 0.55;
      for (let x = 2; x < box.w; x += 2.6 + q() * 3) {
        const nearFlake = Math.abs((((x / box.w) * spans) % 1) - 0.5) * 2;
        const h = (1 + q() * 3.6) * (0.3 + nearFlake);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(x + (q() - 0.5) * 2, y - h);
        g.moveTo(x, y);
        g.lineTo(x + (q() - 0.5) * 2, y + h * 0.7);
        g.stroke();
      }
      for (let i = 1; i < spans; i++) flake(g, (box.w * i) / spans, y, 5.4, 0.26 * i);
    },
  });
}
