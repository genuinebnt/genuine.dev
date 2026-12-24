/** Placing a floating card or toolbar next to what it belongs to, inside the window. */

export type Box = { top: number; bottom: number; left: number; width: number };

export type Size = { width: number; height: number };

/** The part of the window a card may open in. */
export type Room = { width: number; top: number; bottom: number };

/** Space kept between the anchor and the card, and between the card and the room's edge. */
const GAP = 8;

/** What stays at the bottom of a phone's screen: the site's dock and the reading bar. */
const BOTTOM_BARS = ".dock, .rdr-bar";

/**
 * The window's room for a card. One that scrolls with the page slides under the site's bars like the rest of the page, so
 * it must open clear of them; anything else lies over them and has the whole window.
 */
export function roomBetweenBars(inPage: boolean): Room {
  const whole = { width: window.innerWidth, top: 0, bottom: window.innerHeight };
  if (!inPage) return whole;
  const header = document.querySelector(".hdr")?.getBoundingClientRect().bottom ?? 0;
  const bars = [...document.querySelectorAll(BOTTOM_BARS)].map((bar) => bar.getBoundingClientRect()).filter((bar) => bar.height > 0);
  return { ...whole, top: Math.max(0, header), bottom: Math.min(whole.bottom, ...bars.map((bar) => bar.top)) };
}

/**
 * Where a popover sits beside the thing it belongs to: on the `prefer`red side, or the
 * other side when there isn't room; its left edge follows the anchor (or centres on it)
 * but never leaves the room. Beside something too tall for either side it stays in view, over it.
 */
export function placeCard(
  anchor: Box,
  card: Size,
  room: Room,
  { prefer = "below", centre = false, gap = GAP }: { prefer?: "below" | "above"; centre?: boolean; gap?: number } = {},
): { top: number; left: number } {
  const [highest, lowest] = [room.top + GAP, room.bottom - GAP - card.height];
  const sides = [anchor.bottom + gap, anchor.top - gap - card.height];
  if (prefer === "above") sides.reverse();
  const top = sides.find((side) => side >= highest && side <= lowest) ?? Math.max(highest, Math.min(sides[0], lowest));
  const wanted = centre ? anchor.left + anchor.width / 2 - card.width / 2 : anchor.left;
  const maxLeft = Math.max(GAP, room.width - card.width - GAP);
  return { top, left: Math.min(Math.max(GAP, wanted), maxLeft) };
}

/** Where a card sits at the side of something, level with its top: after it when there is room, else before it, and always inside the room. */
export function placeAside(anchor: Box, card: Size, room: Room, gap = 10): { top: number; left: number } {
  const after = anchor.left + anchor.width + gap;
  const left = after + card.width + GAP <= room.width ? after : Math.max(GAP, anchor.left - gap - card.width);
  return { top: Math.max(room.top + GAP, Math.min(anchor.top, room.bottom - GAP - card.height)), left };
}

/** A card placed by a link, and the stretch of its edge that touches the link: how far in from each end of the card. */
export type LinkCardPlace = { top: number; left: number; up: boolean; fromStart: number; fromEnd: number };

/** The card touches its link, all but the button's shadow. */
const LINK_GAP = 3;

/**
 * Where the card of a link in running text sits. A link that runs over has a box on each line: the card hangs from
 * the last one, or stands on the first, so it never covers the link's own words.
 */
export function placeLinkCard(lines: Box[], card: Size, room: Room): LinkCardPlace {
  const first = lines[0];
  const last = lines[lines.length - 1];
  // Field by field: a DOMRect has nothing of its own to spread.
  const beside = (line: Box) => placeCard({ top: first.top, bottom: last.bottom, left: line.left, width: line.width }, card, room, { gap: LINK_GAP });
  const up = beside(last).top < first.top;
  const line = up ? first : last;
  const { top, left } = beside(line);
  return { top, left, up, fromStart: Math.max(0, line.left - left), fromEnd: Math.max(0, left + card.width - (line.left + line.width)) };
}
