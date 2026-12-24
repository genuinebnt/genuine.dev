import { edge, type Air, type Area, type Drawing, type Part } from "./costume";
import { TAU, seeded, type Box, type Pen, type Rand } from "./look";
import { wholeStretch } from "./onTools";
import { standAt } from "./pen";
import { restingEnd } from "./standing";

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

/** On a card more than half of them lie together: against the foot of what stands there, never before its middle, where they would hide something small, or in a drift this far to both sides. */
const TOGETHER = { share: 0.6, foot: [8, 30], drift: [0, 34] };
/** Where about `count` of them lie on the card with this `index`: together round `middle`, or near an end where nothing stands, and the rest all along its edge. The next card in a list has more or fewer, in another place. */
function placesOnCard(box: Box, middle: number | null, count: number, index: number): number[] {
  const q = seeded(index * 37 + 5);
  const [first, last] = [box.r * 0.6 + 4, box.w - box.r * 0.6 - 5];
  const from = middle ?? restingEnd(box, index);
  const [nearest, furthest] = middle === null ? TOGETHER.drift : TOGETHER.foot;
  const many = count - 1 + ((index * 2) % 5);
  const near = Math.round(many * TOGETHER.share);
  return Array.from({ length: many }, (_, i) => {
    if (i >= near) return first + q() * (last - first);
    const share = ((i + 0.15 + q() * 0.7) / near) * 2 - 1;
    return Math.min(last, Math.max(first, from + Math.sign(share) * (nearest + Math.abs(share) ** 1.3 * (furthest - nearest))));
  });
}
/** Small things lying on the card with this `index`, round what stands at `middle` of it if something does. */
export function gather(g: Pen, box: Box, middle: number | null, count: number, index: number, place: Place) {
  placesOnCard(box, middle, count, index).forEach((x, i) => place(g, x, 0, shapeOf(index, i), i, 0));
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
 * Small things gathered on a card that a gust takes when a reader points at it. They come to rest again once they stop.
 * `under` is drawn beneath them and stays.
 */
export function gusty(box: Box, middle: number | null, count: number, index: number, place: Place, under?: (g: Pen) => void): Drawing {
  const still = (g: Pen) => {
    under?.(g);
    gather(g, box, middle, count, index, place);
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
        gather(g, box, middle, count, index, place);
        placesOnCard(box, middle, count, index).forEach((x, i) => {
          const own = seeded(index * 53 + i);
          const wind = (since - own() * 0.5) / (GUST - 0.5);
          if (wind <= 0 || wind >= 1) return;
          g.globalAlpha = Math.min(1, wind * 6) * (1 - wind);
          const lift = Math.sin(wind * Math.PI) * (12 + own() * 18) - wind * wind * 20;
          place(g, x + wind * GUST_REACH * (0.4 + own() * 0.6), -lift, shapeOf(index, i), i, wind);
        });
        g.globalAlpha = 1;
      },
    },
  };
}

/** One kind of small thing that comes down through the air: `count` of them, `seconds` from top to bottom. `p` is how far each one is. */
export type Falling = { count: number; seconds: number; place: (g: Pen, x: number, y: number, q: Rand, i: number, p: number) => void };

/** Small things coming down where a page has room beside its words, half as many beside an article that is being read. */
export function driftDown(g: Pen, t: number, { h, sides, reading }: Air, { count, seconds, place }: Falling) {
  const r = seeded(9);
  for (let i = 0; i < (reading ? count / 2 : count); i++) {
    const p = (r() + t / seconds) % 1;
    const y = ((p * 0.7 + r()) % 1) * h - 20;
    const side = sides[i % 2];
    if (!side) continue;
    g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3) * 0.95;
    place(g, side.x + Math.sin(p * TAU + i) * side.sway, y, seeded(i * 31 + 7), i, p);
  }
  g.globalAlpha = 1;
}

/** The same things for a scene that is drawn smaller than the page. */
export const smaller = ({ seconds, place }: Falling, count: number, size: number): Falling => ({
  count,
  seconds,
  place: (g, x, y, ...rest) => standAt(g, x, y, size, () => place(g, 0, 0, ...rest)),
});

/** How wide a scene is that all `count` of them fall in, and how far one sways. */
const SCENE_WIDE = 540;
const SWAY = 8;
/** The same scene with small things coming down through a part of it. Without motion nothing may hang in the air. */
export function withFalling<Scene extends Drawing | null>(scene: Scene, moving: boolean, { count, seconds, place }: Falling, { x, y, w, h }: Area): Scene | Drawing {
  if (!scene || !moving) return scene;
  const many = Math.ceil((count * w) / SCENE_WIDE);
  return {
    ...scene,
    movesIn: scene.area,
    move: (g, t) => {
      scene.move?.(g, t);
      const r = seeded(27);
      for (let i = 0; i < many; i++) {
        const p = (r() + t / seconds) % 1;
        g.globalAlpha = Math.min(1, Math.sin(p * Math.PI) * 3) * 0.95;
        place(g, x + SWAY * 2 + r() * (w - SWAY * 4) + Math.sin(p * TAU + i) * SWAY, y + 5 + p * (h - 9), seeded(i * 31 + 7), i, p);
      }
      g.globalAlpha = 1;
    },
  };
}
/** The same beside a page's title, where they fall only as high as the title's own row, or a phone's row of buttons: over that are words. */
export const withFallingBeside = ({ room }: Part, scene: Drawing | null, moving: boolean, falling: Falling) => {
  if (!room || !scene) return scene;
  const { x, w } = wholeStretch(room);
  return withFalling({ ...scene, area: { ...scene.area, x: x - 10, w: w + 20 } }, moving, falling, { x, w, y: room.floor - room.tall, h: room.tall });
};
