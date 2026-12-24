import type { cherry } from "../cherry";
import { around, type Drawing, type Part } from "../costume";
import { seeded, type Look } from "../look";

/** A section's line that is a thin branch in flower. */
export function flowerLine({ light, tone }: Look, { bark, blossom, bud }: ReturnType<typeof cherry>) {
  return ({ box, index }: Part): Drawing => ({
    area: around(box, 12),
    still: (g) => {
      const q = seeded(31 + index);
      const y = (x: number) => box.h / 2 + Math.sin(x * 0.027) * 2.2 + Math.sin(x * 0.09) * 0.7;
      g.strokeStyle = tone(light ? 0.6 : 0.46, bark);
      for (let x = 0; x < box.w - 3; x += 3) {
        g.lineWidth = 1.9 - (1.3 * x) / box.w;
        g.beginPath();
        g.moveTo(x, y(x));
        g.lineTo(x + 3, y(x + 3));
        g.stroke();
      }
      for (let x = 14; x < box.w - 6; x += 15 + q() * 22) {
        const side = q() < 0.5 ? -1 : 1;
        const long = 4 + q() * 4;
        const ex = x + 4 + q() * 3;
        const ey = y(x) + side * long;
        g.strokeStyle = tone(light ? 0.6 : 0.46, bark);
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x, y(x));
        g.quadraticCurveTo(x + 3, y(x) + side * long * 0.4, ex, ey);
        g.stroke();
        const many = q();
        if (many < 0.3) {
          bud(g, ex, ey, 2.5, side * 1.1);
          continue;
        }
        blossom(g, ex, ey, 3.9 + q() * 1.1, q() * 6, 0.9);
        if (many > 0.6) blossom(g, ex + 5.4, ey - side * 2, 3.4, q() * 6, 0.9);
        if (many > 0.82) blossom(g, ex - 4.6, ey + side * 0.6, 3.2, q() * 6, 0.86);
      }
    },
  });
}
