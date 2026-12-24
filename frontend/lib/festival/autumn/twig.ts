import { branches, type Pt } from "../branches";
import { around, type Drawing, type Part } from "../costume";
import { seeded, type Look } from "../look";
import { autumnInks } from "./inks";
import type { litter } from "./litter";

/** A section's line that is a thin twig with its last leaves. */
export function leafyTwig(look: Look, { leafInk, maple, oak, acorn }: ReturnType<typeof litter>) {
  const { tone } = look;
  const { bark } = autumnInks(look);
  const { limb } = branches(look);
  return ({ box, index }: Part): Drawing => ({
    area: around(box, 12),
    still: (g) => {
      const q = seeded(index * 53 + 17);
      const y = box.h / 2;
      const count = Math.max(2, Math.round(box.w / 38));
      const path = Array.from({ length: count + 1 }, (_, i): Pt => [(box.w * i) / count, y + (i && i < count ? (q() - 0.5) * 2.6 : 0)]);
      limb(g, path, 1.7, 1, tone(0.6, bark), q);
      for (let i = 1; i < count; i++) {
        const [x, at] = path[i];
        const side = i % 2 ? -1 : 1;
        g.strokeStyle = tone(0.6, bark);
        g.lineWidth = 0.7;
        g.beginPath();
        g.moveTo(x - 4, at);
        g.lineTo(x + 1, at + side * 3);
        g.stroke();
        if (i % 6 === 3) {
          // An acorn's stalk always leaves the twig from below.
          g.beginPath();
          g.moveTo(x - 2, at);
          g.lineTo(x + 1.6, at + 1.4);
          g.stroke();
          acorn(g, x + 1, at + 4, 0.78, -0.2);
        } else if (i % 3) oak(g, x + 1, at + side * 2.6, side * 0.6, 8.4, leafInk(q));
        else maple(g, x + 2, at + side * 4.6, side > 0 ? 2.4 : 0.7, 9, leafInk(q));
      }
    },
  });
}
