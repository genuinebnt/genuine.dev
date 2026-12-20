import { nextScrollDirection, type ScrollDirection } from "./scrollDirection";

/** How far down the page the header stays put before it may slide away: about its own height. */
export const AWAY_AFTER_PX = 120;

/**
 * Whether the reading header is away: it leaves while the reader scrolls down past the top of the page and
 * returns on the first scroll up, or on reaching the top again.
 */
export function chromeIsAway(direction: ScrollDirection, scrollY: number): boolean {
  return direction === "down" && scrollY > AWAY_AFTER_PX;
}

/** One scroll step for the header: the direction moved and whether the header is away after it. */
export function stepChromeAway(direction: ScrollDirection, from: number, to: number): { direction: ScrollDirection; away: boolean } {
  const next = nextScrollDirection(direction, from, to);
  return { direction: next, away: chromeIsAway(next, to) };
}
