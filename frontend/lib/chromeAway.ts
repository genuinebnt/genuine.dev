import { nextScrollDirection, type ScrollDirection } from "./scrollDirection";

/** How far down the page the header stays put before it may slide away: about its own height. */
export const AWAY_AFTER_PX = 120;

/** Within this many pixels of the page's end the bars are always shown, so the footer and its controls are never hidden. */
export const END_PX = 8;

/**
 * Whether the header and dock are away: they leave while the reader scrolls down past the top of the page and return
 * on the first scroll up, or on reaching either end of the page. `maxScroll` is how far the page can scroll.
 */
export function chromeIsAway(direction: ScrollDirection, scrollY: number, maxScroll: number): boolean {
  return direction === "down" && scrollY > AWAY_AFTER_PX && scrollY < maxScroll - END_PX;
}

/**
 * One scroll step for the bars: the direction moved and whether they are away after it. The position is held
 * inside the page, so iOS's rubber-band past either end is not a scroll up or down.
 */
export function stepChromeAway(
  direction: ScrollDirection,
  from: number,
  to: number,
  maxScroll: number,
): { direction: ScrollDirection; away: boolean } {
  const held = (y: number) => Math.min(Math.max(y, 0), Math.max(maxScroll, 0));
  const next = nextScrollDirection(direction, held(from), held(to));
  return { direction: next, away: chromeIsAway(next, held(to), maxScroll) };
}
