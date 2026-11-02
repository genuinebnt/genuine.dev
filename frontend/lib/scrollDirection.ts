/** Movement under this many pixels is jitter (momentum, touch noise), not a change of direction. */
const DIRECTION_THRESHOLD_PX = 6;

export type ScrollDirection = "up" | "down";

/** The direction after the page moved from `from` to `to`; unchanged while the movement is jitter. */
export function nextScrollDirection(current: ScrollDirection, from: number, to: number): ScrollDirection {
  if (to - from > DIRECTION_THRESHOLD_PX) return "down";
  if (from - to > DIRECTION_THRESHOLD_PX) return "up";
  return current;
}
