import { around, type Drawing, type Part } from "../costume";
import { seeded, type Look } from "../look";
import { at, stroke } from "../pen";
import type { Place } from "../scatter";
import { autumnInks } from "./inks";

/** How far under the middle of a section's line the grass is, and how high a post stands on it. */
const FOOT = 7;
const POST = 11;
const PANEL = 46;

/** A low wooden fence in place of a section's line. What the wind brought lies against its foot. */
export function fence(look: Look, lying: Place) {
  const { light, tone } = look;
  const { bark } = autumnInks(look);
  const rail = tone(light ? 0.5 : 0.44, bark);
  const post = tone(light ? 0.78 : 0.66, bark);

  return ({ box, index }: Part): Drawing => ({
    area: around(box, 13),
    replaces: true,
    still: (g) =>
      at(g, 0, box.h / 2 + FOOT, 0, 1, () => {
        const q = seeded(index * 53 + 17);
        const panels = Math.max(1, Math.round((box.w - 4) / PANEL));
        const posts = Array.from({ length: panels + 1 }, (_, i) => ({ x: 2 + ((box.w - 4) * i) / panels, top: -POST - (q() - 0.5) * 1.6 }));
        posts.slice(1).forEach(({ x }, i) => {
          for (const high of [8.2, 4]) stroke(g, rail, 1.5, posts[i].x, -high + (q() - 0.5) * 0.9, x, -high + (q() - 0.5) * 0.9);
        });
        for (const { x, top } of posts) stroke(g, post, 2.4, x, 0, x, top);
        // Leaves gather where a post stops them, on the side the wind comes from.
        posts.slice(1).forEach(({ x }) => {
          const many = q() < 0.42 ? 1 + Math.floor(q() * 3) : 0;
          for (let i = 0; i < many; i++) lying(g, x - 4 - i * 6 - q() * 2, 0.6, q, i, 0);
        });
      }),
  });
}
