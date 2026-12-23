/** Placing a floating card or toolbar next to what it belongs to, inside the window. */

export type Box = { top: number; bottom: number; left: number; width: number };

/** Space kept between the anchor and the card, and between the card and the window's edge. */
const GAP = 8;

/**
 * Where a popover sits beside the thing it belongs to: on the `prefer`red side, or the
 * other side when there isn't room; its left edge follows the anchor (or centres on it)
 * but never leaves the window.
 */
export function placeCard(
  anchor: Box,
  card: { width: number; height: number },
  viewport: { width: number; height: number },
  { prefer = "below", centre = false, gap = GAP }: { prefer?: "below" | "above"; centre?: boolean; gap?: number } = {},
): { top: number; left: number } {
  const below = anchor.bottom + gap;
  const above = anchor.top - gap - card.height;
  const fitsBelow = below + card.height + GAP <= viewport.height;
  const fitsAbove = above >= GAP;
  const top = prefer === "below" ? (fitsBelow || !fitsAbove ? below : above) : fitsAbove || !fitsBelow ? above : below;
  const wanted = centre ? anchor.left + anchor.width / 2 - card.width / 2 : anchor.left;
  const maxLeft = Math.max(GAP, viewport.width - card.width - GAP);
  return { top, left: Math.min(Math.max(GAP, wanted), maxLeft) };
}

/** A card placed by a link, and the stretch of its edge that touches the link: how far in from each end of the card. */
export type LinkCardPlace = { top: number; left: number; up: boolean; fromStart: number; fromEnd: number };

/** The card touches its link, all but the button's shadow. */
const LINK_GAP = 3;

/**
 * Where the card of a link in running text sits. A link that runs over has a box on each line: the card hangs from
 * the last one, or stands on the first, so it never covers the link's own words.
 */
export function placeLinkCard(lines: Box[], card: { width: number; height: number }, viewport: { width: number; height: number }): LinkCardPlace {
  const first = lines[0];
  const last = lines[lines.length - 1];
  // Field by field: a DOMRect has nothing of its own to spread.
  const beside = (line: Box) => placeCard({ top: first.top, bottom: last.bottom, left: line.left, width: line.width }, card, viewport, { gap: LINK_GAP });
  const up = beside(last).top < first.top;
  const line = up ? first : last;
  const { top, left } = beside(line);
  return { top, left, up, fromStart: Math.max(0, line.left - left), fromEnd: Math.max(0, left + card.width - (line.left + line.width)) };
}
