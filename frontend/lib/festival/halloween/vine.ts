import { branches } from "../branches";
import { around, type Drawing, type Part } from "../costume";
import { seeded, type Look } from "../look";
import { halloweenInks } from "./inks";
import type { pumpkins } from "./pumpkin";

/** A section's line that is a vine with tendrils and two small pumpkins. */
export function vineLine(look: Look, { pumpkin }: Pick<ReturnType<typeof pumpkins>, "pumpkin">) {
  const { tone } = look;
  const { fallen, vine } = halloweenInks(look);
  const { leaf } = branches(look);
  return ({ box, index }: Part): Drawing => ({
    area: around(box, 14),
    still: (g) => {
      const q = seeded(31 + index);
      const y = (x: number) => box.h / 2 + Math.sin(x * 0.031) * 2.6 + Math.sin(x * 0.083) * 0.9;
      g.strokeStyle = tone(0.8, vine);
      g.lineWidth = 1.1;
      g.beginPath();
      for (let x = 0; x <= box.w; x += 3) g.lineTo(x, y(x));
      g.stroke();
      for (let x = 12; x < box.w - 10; x += 17 + q() * 15) {
        const side = q() < 0.5 ? 1 : -1;
        const from = y(x);
        const what = q();
        if (what < 0.62) {
          g.lineWidth = 0.7;
          g.beginPath();
          g.moveTo(x, from);
          g.quadraticCurveTo(x + 2, from + side * 3, x + 4, from + side * 4.4);
          g.stroke();
          leaf(g, x + 4, from + side * 4.4, side * (0.5 + q() * 0.5), 6 + q() * 2.6, q() < 0.7 ? tone(0.72 + q() * 0.2, vine) : tone(0.8, fallen[Math.floor(q() * 4)]));
        } else if (what < 0.86) {
          g.lineWidth = 0.6;
          g.beginPath();
          g.moveTo(x, from);
          g.bezierCurveTo(x + 3, from + side * 7, x + 10, from + side * 6, x + 8.4, from + side * 3);
          g.bezierCurveTo(x + 7, from + side, x + 4.6, from + side * 3, x + 6.4, from + side * 4.4);
          g.stroke();
        }
      }
      for (const share of [0.27, 0.74]) pumpkin(g, box.w * share, y(box.w * share) + 7, 0.46, { H: 14, n: 3, seed: 11 + index });
    },
  });
}
