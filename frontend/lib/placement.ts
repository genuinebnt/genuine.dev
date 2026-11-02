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
  { prefer = "below", centre = false }: { prefer?: "below" | "above"; centre?: boolean } = {},
): { top: number; left: number } {
  const below = anchor.bottom + GAP;
  const above = anchor.top - GAP - card.height;
  const fitsBelow = below + card.height + GAP <= viewport.height;
  const fitsAbove = above >= GAP;
  const top = prefer === "below" ? (fitsBelow || !fitsAbove ? below : above) : fitsAbove || !fitsBelow ? above : below;
  const wanted = centre ? anchor.left + anchor.width / 2 - card.width / 2 : anchor.left;
  const maxLeft = Math.max(GAP, viewport.width - card.width - GAP);
  return { top, left: Math.min(Math.max(GAP, wanted), maxLeft) };
}
