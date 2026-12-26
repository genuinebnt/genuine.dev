import type { Drawing, Room } from "./costume";
import type { Pen } from "./look";
import { at } from "./pen";
import { PICTURE_LOOP } from "./stage";

/**
 * One picture beside a page's title, from end to end: from `from` to half a `WIDE_PLACE`, with its ground at 0 and nothing over `TALLEST` high.
 * What matters stands on the last 280 of it, for a page's large card and a phone; the rest is there where there is room. It fades out at its ends by itself.
 */
export type Vista = {
  view: (g: Pen, from: number) => void;
  /** What moves in it: `t` goes from 0 to `PICTURE_LOOP` seconds, and then everything is back where it began. */
  moves?: (g: Pen, t: number, from: number) => void;
};
/** The kind of place a picture is in: the large card of a page, whose whole height it fills, or the strip of a phone, which goes from edge to edge. */
export type Frame = Pick<Room, "isDeep" | "isStrip">;

export const TALLEST = 124;
/** How high up the last of a wide place is, and how much of that may reach over the top of the title's row. */
export const HIGHEST = 112;
export const OVER_ROW = 14;
/** How much ground the place beside a title takes, across, with its thin ends. */
export const WIDE_PLACE = 460;
/** A place goes on for this much at most, so there is open ground after a title on the widest pages. */
export const LONGEST = 1120;
/** Where a picture ends at the right, and how far up it may be painted. */
export const RIGHT = WIDE_PLACE / 2;
export const HIGH = 122;
/** Beside a title on a wide page the ground runs out towards the words, and so does the air over it: nothing of it is further left than this, and it is whole so much further right. */
export const AIR = { from: -430, thins: 260 };
/** Narrower than this no picture fits, and smaller than this nobody can see what is on it: it loses its far end first. */
const NARROWEST = 150;
const SMALLEST = 0.65;
/** How much of it the strip of a phone shows, how large it may get in a page's large card, and over how much it fades out. */
const STRIP_SHOWS = 0.86;
const LARGEST = 1.34;
const FADES = { left: 130, right: 26, top: 14 };

/** A picture in the room a page has beside its title, its left end faded out towards the words. */
export function vistaIn(room: Room, { view, moves }: Vista): Drawing | null {
  const { isStrip = false, isDeep = false } = room;
  if (room.w < NARROWEST) return null;
  // In a large card it fills the height, and only its right end may fit. A strip goes from edge to edge.
  const most = isStrip ? room.free / LONGEST : 0;
  const size = isDeep ? Math.min(LARGEST, room.tall / HIGHEST) : Math.max(most, Math.min(1, Math.max(SMALLEST, room.free / (isStrip ? WIDE_PLACE * STRIP_SHOWS : WIDE_PLACE)), (room.tall + OVER_ROW) / HIGHEST));
  const from = RIGHT - Math.min(room.free / size, LONGEST);
  const [x, y] = [room.x + room.w, room.floor - 1];
  // It ends where the box under it begins: a foot over that edge would lie on the box.
  const area = { x: x - (RIGHT - from) * size, y: y - TALLEST * size, w: (RIGHT - from) * size, h: TALLEST * size + 1 };
  const faded = (g: Pen, draw: () => void) => {
    at(g, x - RIGHT * size, y, 0, size, draw);
    g.save();
    g.globalCompositeOperation = "destination-in";
    const fade = (G: CanvasGradient, stops: readonly (readonly [number, number])[]) => {
      for (const [share, alpha] of stops) G.addColorStop(share, `rgba(0,0,0,${alpha})`);
      g.fillStyle = G;
      g.fillRect(area.x, area.y, area.w, area.h);
    };
    const thin = Math.min(0.22, FADES.left / (RIGHT - from));
    if (!isStrip) fade(g.createLinearGradient(area.x, 0, area.x + area.w, 0), [[0, 0], [thin * 0.5, 0.4], [thin, 1], [1 - FADES.right / (RIGHT - from), 1], [1, 0]]);
    fade(g.createLinearGradient(0, area.y, 0, area.y + area.h), [[0, 0], [FADES.top / TALLEST, 1], [1, 1]]);
    g.restore();
  };
  return { area, loop: PICTURE_LOOP, still: (g) => faded(g, () => view(g, from)), move: moves && ((g, t) => faded(g, () => moves(g, t, from))) };
}
