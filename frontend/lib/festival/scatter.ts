import type { Air } from "./costume";
import { seeded, type Box, type Pen, type Rand } from "./look";

/** Puts one small thing down at x, y. `q` is its own stream, so it keeps its shape while others come and go. */
export type Place = (g: Pen, x: number, y: number, q: Rand, i: number) => void;

/** Small things lying along the top of a box, `pile` of them in a drift `run` wide at one end. */
export function scatter(g: Pen, box: Box, count: number, seed: number, place: Place, { pile = 0.6, run = 54 } = {}) {
  const q = seeded(seed * 37 + 5);
  const fromRight = q() < 0.5;
  for (let i = 0; i < count; i++) {
    const along = i < count * pile ? q() ** 1.5 * Math.min(run, box.w * 0.8) : q() * box.w * 0.82;
    const x = fromRight ? box.x + box.w - box.r * 0.6 - 5 - along : box.x + box.r * 0.6 + 4 + along;
    place(g, x, box.y, seeded(seed * 991 + i * 17), i);
  }
}

/** Small things coming down the page's two margins, `seconds` from top to bottom. `p` is how far each one is. */
export function driftDown(
  g: Pen,
  t: number,
  { w, h, left, right }: Air,
  count: number,
  seconds: number,
  place: (g: Pen, x: number, y: number, q: Rand, i: number, p: number) => void,
) {
  const r = seeded(9);
  for (let i = 0; i < count; i++) {
    const p = (r() + t / seconds) % 1;
    const y = ((p * 0.7 + r()) % 1) * h - 20;
    const margin = i % 2 ? right : left;
    if (margin < 12) continue;
    const middle = Math.min(margin / 2, 20);
    const x = (i % 2 ? w - middle : middle) + Math.sin(p * Math.PI * 2 + i) * Math.min(13, margin * 0.3);
    g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3) * 0.95;
    place(g, x, y, seeded(i * 31 + 7), i, p);
  }
  g.globalAlpha = 1;
}
