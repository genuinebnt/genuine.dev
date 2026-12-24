import { around, type Drawing, type Part } from "../costume";
import { seeded, type Look } from "../look";
import { at, fill, line } from "../pen";
import type { bats } from "./bats";
import type { pumpkins } from "./pumpkin";

/** How far under the middle of a section's line the ground is, and how far apart the bars stand. */
const GROUND = 8;
const BAR = 8;
const BARS = 12;

type Drawn = Pick<ReturnType<typeof bats>, "bat"> & Pick<ReturnType<typeof pumpkins>, "pumpkin">;

/** Low iron railings in place of a section's line, with a pumpkin set down in front and a bat over them. */
export function railings(look: Look, { bat, pumpkin }: Drawn) {
  const { light, tone } = look;
  const iron = light ? [92, 92, 108] : [150, 150, 172];
  const bar = tone(light ? 0.62 : 0.56, iron);
  const post = tone(light ? 0.85 : 0.76, iron);

  return ({ box, index }: Part): Drawing => ({
    area: around(box, 15),
    replaces: true,
    still: (g) =>
      at(g, 0, box.h / 2 + GROUND, 0, 1, () => {
        const q = seeded(31 + index);
        const count = Math.max(BARS, Math.round((box.w - 4) / BAR / BARS) * BARS);
        const step = (box.w - 4) / count;
        let bars = "", tips = "", posts = "", knobs = "";
        for (let i = 0; i <= count; i++) {
          const x = 2 + i * step;
          if (i % BARS === 0) {
            posts += `M${x} 0 V-11 `;
            knobs += `M${x - 1.5} -12.2 a1.5 1.5 0 1 0 3 0 a1.5 1.5 0 1 0 -3 0 Z `;
          } else {
            bars += `M${x} 0 V-8.4 `;
            tips += `M${x - 1.1} -8.4 L${x} -11 L${x + 1.1} -8.4 Z `;
          }
        }
        line(g, bar, 0.8, `${bars} M2 -1.8 H${box.w - 2} M2 -7 H${box.w - 2}`);
        fill(g, bar, tips);
        line(g, post, 1.6, posts);
        fill(g, post, knobs);
        const place = [0.3, 0.68, 0.5][index % 3] * box.w;
        pumpkin(g, place, 0.8, 0.5, { H: 14, n: 3, seed: 11 + index });
        if (box.w > 260) bat(g, place + (index % 2 ? -1 : 1) * box.w * 0.3 * (0.8 + q() * 0.2), -16, 7, 0.5, -0.1, light ? tone(0.72) : tone(0.62, iron));
      }),
  });
}
