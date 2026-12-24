import { around, type Drawing, type Part } from "../costume";
import type { cherry } from "../cherry";
import { seeded, type Look, type Pen } from "../look";
import { at } from "../pen";

/** How far under the middle of a section's line the water lies. */
const LEVEL = 4;
/** Where along its line the boat has got to, on one line after the other. */
const SAILED = [0.62, 0.28, 0.8];

/** A narrow stream in place of a section's line. It carries petals, and a paper boat that somebody has let go. */
export function stream(look: Look, { petal }: Pick<ReturnType<typeof cherry>, "petal">, paperBoat: (g: Pen) => void) {
  const { light, tone } = look;
  const water = light ? [92, 142, 178] : [126, 172, 206];
  const wave = (x: number) => Math.sin(x * 0.075) * 0.9 + Math.sin(x * 0.031 + 1) * 0.6;

  return ({ box, index }: Part): Drawing => ({
    area: around(box, 12),
    replaces: true,
    still: (g) =>
      at(g, 0, box.h / 2 + LEVEL, 0, 1, () => {
        const q = seeded(31 + index);
        g.lineCap = "round";
        g.strokeStyle = tone(light ? 0.62 : 0.58, water);
        g.lineWidth = 1.1;
        g.beginPath();
        for (let x = 0; x <= box.w; x += 3) g.lineTo(x, wave(x));
        g.stroke();
        g.strokeStyle = tone(0.34, water);
        g.lineWidth = 0.9;
        for (const under of [2.7, 5.2])
          for (let x = q() * 30; x < box.w - 20; ) {
            const long = 10 + q() * 26;
            g.beginPath();
            for (let d = 0; d <= long; d += 3) g.lineTo(x + d, under + wave(x + d + under * 9) * 0.8);
            g.stroke();
            x += long + under * 5 + q() * 34;
          }
        const boat = box.w * SAILED[index % SAILED.length];
        for (let x = 12 + q() * 20; x < box.w - 10; x += 26 + q() * 74) {
          if (Math.abs(x - boat) < 20) continue;
          petal(g, x, wave(x) - 0.9, (q() - 0.5) * 0.6, 4.6 + q() * 1.6, 0.62, 1);
          if (q() < 0.35) petal(g, x + 6, wave(x + 6) - 0.7, q() * 0.6, 4, 0.55, 0.9);
        }
        if (box.w > 90) at(g, boat, wave(boat) + 1, 0.05, 1, () => paperBoat(g));
      }),
  });
}
