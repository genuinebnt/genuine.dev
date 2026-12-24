import { around, type Drawing, type Part } from "../costume";
import { TAU, type Look } from "../look";
import { partyInks } from "./inks";

/** A string of small paper flags in place of a section's line. */
export function flagLine(look: Look) {
  const { light, tone } = look;
  const { cream, paper } = partyInks(look);
  return ({ box, index }: Part): Drawing => ({
    area: around(box, 10),
    still: (g) => {
      const swags = Math.max(1, Math.round(box.w / 150));
      const width = box.w / swags;
      const y = box.h / 2 - 2.6;
      for (let k = 0; k < swags; k++) {
        const at = (u: number) => [k * width + width * u, y + 20 * u * (1 - u)] as const;
        g.strokeStyle = tone(0.5);
        g.lineWidth = 0.8;
        g.beginPath();
        for (let i = 0; i <= 20; i++) g.lineTo(...at(i / 20));
        g.stroke();
        const count = Math.round(width / 13);
        for (let i = 0; i < count; i++) {
          const [x, top] = at((i + 0.5) / count);
          const ink = paper[(i + k * 2 + index) % paper.length];
          g.fillStyle = ink === cream && light ? tone(1, [222, 206, 176]) : tone(light ? 0.82 : 0.68, ink);
          g.beginPath();
          g.moveTo(x - 3.4, top);
          g.lineTo(x + 3.4, top);
          g.lineTo(x, top + 6.6);
          g.fill();
        }
        g.fillStyle = tone(0.7);
        g.beginPath();
        g.arc(k * width, y, 1.2, 0, TAU);
        g.fill();
      }
    },
  });
}
