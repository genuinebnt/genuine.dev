import type { IndexDocument } from "./api";

/**
 * Hover previews (Extras board): which published page a link points at, and where its
 * card goes. Pure, so both are testable without a browser.
 */

/** The page an internal link opens, or null for anything else (external, an anchor, a file). */
export function previewTarget(
  href: string,
  origin: string,
  byPath: ReadonlyMap<string, IndexDocument>,
): IndexDocument | null {
  let url: URL;
  try {
    url = new URL(href, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, "") : url.pathname;
  return byPath.get(path) ?? null;
}

export type Box = { top: number; bottom: number; left: number; width: number };

/** Space kept between the link and the card, and between the card and the window's edge. */
const GAP = 8;

/**
 * Where the card sits: under the link, or over it when there isn't room below; its left
 * edge follows the link but never leaves the window.
 */
export function placeCard(
  link: Box,
  card: { width: number; height: number },
  viewport: { width: number; height: number },
): { top: number; left: number } {
  const below = link.bottom + GAP;
  const fitsBelow = below + card.height + GAP <= viewport.height;
  const above = link.top - GAP - card.height;
  const top = fitsBelow || above < GAP ? below : above;
  const maxLeft = Math.max(GAP, viewport.width - card.width - GAP);
  const left = Math.min(Math.max(GAP, link.left), maxLeft);
  return { top, left };
}
