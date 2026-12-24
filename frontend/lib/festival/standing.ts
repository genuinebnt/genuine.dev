import { cardEnd, edge, isTooClose, standingRoom, type Area, type Drawing, type Part } from "./costume";
import type { Box, Pen } from "./look";

/** Something that stands on a card with its feet at x, 0. `on` from 0 to 1 is how awake it is, `since` the seconds it has been. */
export type Standing = (g: Pen, x: number, on: number, since: number) => void;
/** What a tile, a button or a bar is large enough for, its foot at x. `i` says which of the festival's trifles it is. */
export type Trifle = (g: Pen, x: number, i: number, at?: { size?: number; y?: number }) => void;
/** What takes turns on the cards, the room the largest of them needs to each side of its foot and over it, and what lies there where that is too tall. */
export type OnCards = { things: Standing[]; half: number; tall: number; trifle: Trifle };
/** The room a trifle needs to each side and over it. */
const TRIFLE = { half: 10, tall: 11, size: 0.8 };

/**
 * Where something small lies on a card that nothing stands on: towards one end or the other. In a list the cards are seen under each other. The golden
 * ratio keeps what lies on one of them well away from the place on the next, and the far right is left to what stands on the first of them.
 */
export function restingEnd({ w, r }: Box, index: number): number {
  const share = (0.3 + index * 0.618) % 1;
  const [corner, stretch, standing] = [r + 26, Math.min(110, w * 0.25), Math.min(60, w * 0.18)];
  return share < 0.5 ? corner + share * 2 * stretch : w - corner - standing - (1 - share) * 2 * stretch;
}

/** Where a trifle has its foot, if there is one. Never on all of them: the same on every one reads as a pattern. */
export const trifleAt = {
  tile: ({ w, r }: Box, index: number) => (index % 2 ? null : w - r - 14),
  button: ({ r }: Box, index: number) => (index % 2 ? null : r + 11),
  /** The bars at the top of the header have no room over them. */
  bar: ({ box, index, roomOver }: Part) => (box.h > 20 && index % 3 < 2 && roomOver() >= TRIFLE.tall ? (index % 2 ? box.r + 14 : box.w - box.r - 14) : null),
};
export const trifleOn = {
  tile: (g: Pen, box: Box, index: number, trifle: Trifle) => {
    const x = trifleAt.tile(box, index);
    if (x !== null) trifle(g, x, index / 2);
  },
  button: (g: Pen, box: Box, index: number, trifle: Trifle) => {
    const x = trifleAt.button(box, index);
    if (x !== null) trifle(g, x, index / 2, { size: TRIFLE.size });
  },
  bar: (g: Pen, part: Part, trifle: Trifle) => {
    const x = trifleAt.bar(part);
    if (x !== null) trifle(g, x, part.index, { size: TRIFLE.size });
  },
};

/** How far the light of a lamp reaches over the largest of them. */
const LIGHT = 12;
/** The smallest area that holds both. */
function covering(a: Area, b: Area): Area {
  const [x, y] = [Math.min(a.x, b.x), Math.min(a.y, b.y)];
  return { x, y, w: Math.max(a.x + a.w, b.x + b.w) - x, h: Math.max(a.y + a.h, b.y + b.h) - y };
}
const apart = (g: Pen, draw: () => void) => {
  g.save();
  draw();
  g.restore();
};

/** Steam over something warm: a wisp from each of `from`, starting at y. `on` is how much of it there is. */
export function steam(g: Pen, from: number[], y: number, ink: string, on: number, since: number) {
  g.strokeStyle = ink;
  g.lineWidth = 0.8;
  g.globalAlpha = 0.35 + on * 0.5;
  for (const [i, x] of from.entries()) {
    const sway = Math.sin(since * 2.4 + i * 2) * 1.3;
    g.beginPath();
    g.moveTo(x, y);
    g.quadraticCurveTo(x + sway + 1, y - 2, x, y - 4);
    g.quadraticCurveTo(x - sway - 1, y - 6, x + 0.4, y - 7.8);
    g.stroke();
  }
  g.globalAlpha = 1;
}

/**
 * What lies on a card with one of `things` standing in it. `lie` draws what lies there, told where the thing stands. Cards that follow each
 * other closely have only something low, and not all of them. Where words are in the way nothing stands, and `lie` is told null.
 */
export function withStanding(part: Part, lie: (at: number | null) => Drawing, { things, half, tall, trifle }: OnCards): Drawing {
  const { box, index } = part;
  if (isTooClose(part, tall)) {
    // Small enough that it fits between the two whole.
    const size = Math.min(TRIFLE.size, (part.roomOver() - 1) / TRIFLE.tall);
    const x = index % 2 ? null : standingRoom(part, restingEnd(box, index), TRIFLE.half, TRIFLE.tall * size);
    return standingIn(lie(x), box, x, TRIFLE.tall, (g, foot) => trifle(g, foot, index / 2, { size }));
  }
  const x = standingRoom(part, cardEnd(box, index + 5, 22), half, tall);
  return standingIn(lie(x), box, x, tall, things[index % things.length]);
}
function standingIn(lying: Drawing, box: Box, x: number | null, tall: number, thing: Standing): Drawing {
  if (x === null) return lying;
  const { touched } = lying;
  return {
    ...lying,
    area: covering(lying.area, edge(box, tall + LIGHT, 0)),
    still: (g) => {
      apart(g, () => thing(g, x, 0, 0));
      lying.still?.(g);
    },
    touched: {
      area: covering(touched?.area ?? lying.area, edge(box, tall + 14, 0)),
      lasts: touched?.lasts ?? 0,
      draw: (g, away, since) => {
        apart(g, () => thing(g, x, away, since));
        if (touched) touched.draw(g, away, since);
        else lying.still?.(g);
      },
    },
  };
}
