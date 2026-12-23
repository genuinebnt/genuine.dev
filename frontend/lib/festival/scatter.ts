import { edge, type Air, type Drawing, type Part } from "./costume";
import { seeded, type Box, type Pen, type Rand } from "./look";

/** Puts one small thing down at x, y. `q` is its own stream, so it keeps its shape while others come and go; `wind` goes from 0, at rest, to 1 as it is blown off. */
export type Place = (g: Pen, x: number, y: number, q: Rand, i: number, wind: number) => void;
type Spread = { pile?: number; run?: number };

/** Where they lie: along the top of a box, `pile` of them in a drift `run` wide at one end. */
function restingPlaces(box: Box, count: number, seed: number, { pile = 0.6, run = 54 }: Spread): number[] {
  const q = seeded(seed * 37 + 5);
  const fromRight = q() < 0.5;
  return Array.from({ length: count }, (_, i) => {
    const along = i < count * pile ? q() ** 1.5 * Math.min(run, box.w * 0.8) : q() * box.w * 0.82;
    return fromRight ? box.x + box.w - box.r * 0.6 - 5 - along : box.x + box.r * 0.6 + 4 + along;
  });
}
const shapeOf = (seed: number, i: number) => seeded(seed * 991 + i * 17);

/** Small things lying along the top of a box. */
export function scatter(g: Pen, box: Box, count: number, seed: number, place: Place, spread: Spread = {}) {
  restingPlaces(box, count, seed, spread).forEach((x, i) => place(g, x, box.y, shapeOf(seed, i), i, 0));
}

/** Small things on the top edge of a panel that opens over the page: the first count for a phone, the second for a wide panel. */
export const onPanel = ({ box, index }: Part, [few, many]: [number, number], lying: Place, above = 12): Drawing => ({
  area: edge(box, above, 8),
  still: (g) => scatter(g, box, box.w > 500 ? many : few, index + 31, lying),
});
/** One small thing on the top edge of a key. */
export const onKey = ({ box, index }: Part, above: number, lying: Place): Drawing => ({ area: edge(box, above, 3), still: (g) => scatter(g, box, 1, index + 83, lying) });

/** How long a gust lasts, in seconds, and how far it carries things. */
const GUST = 2;
const GUST_REACH = 90;

/**
 * Small things lying on a card that a gust takes when a reader points at it. They come to rest again once they stop.
 * `under` is drawn beneath them and stays.
 */
export function gusty(box: Box, count: number, seed: number, place: Place, under?: (g: Pen) => void): Drawing {
  const still = (g: Pen) => {
    under?.(g);
    scatter(g, box, count, seed, place);
  };
  return {
    area: { x: 0, y: -12, w: box.w, h: Math.min(box.h, 80) + 12 },
    still,
    touched: {
      area: { x: 0, y: -44, w: box.w + GUST_REACH, h: Math.min(box.h, 80) + 44 },
      lasts: GUST,
      draw: (g, away, since) => {
        under?.(g);
        g.globalAlpha = 1 - away;
        scatter(g, box, count, seed, place);
        restingPlaces(box, count, seed, {}).forEach((x, i) => {
          const own = seeded(seed * 53 + i);
          const wind = (since - own() * 0.5) / (GUST - 0.5);
          if (wind <= 0 || wind >= 1) return;
          g.globalAlpha = Math.min(1, wind * 6) * (1 - wind);
          const lift = Math.sin(wind * Math.PI) * (12 + own() * 18) - wind * wind * 20;
          place(g, x + wind * GUST_REACH * (0.4 + own() * 0.6), box.y - lift, shapeOf(seed, i), i, wind);
        });
        g.globalAlpha = 1;
      },
    },
  };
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
