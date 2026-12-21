/** A touch that moved mostly sideways, far and fast enough, is a swipe between steps. */
const MIN_DISTANCE = 56;
const MAX_MS = 700;
const SIDEWAYS = 1.8;

/** `"next"` for a swipe towards the left (the page turns forward), `"back"` for one towards the right, else `null`. */
export function swipeDirection(dx: number, dy: number, ms: number): "next" | "back" | null {
  if (ms > MAX_MS || Math.abs(dx) < MIN_DISTANCE || Math.abs(dx) < Math.abs(dy) * SIDEWAYS) return null;
  return dx < 0 ? "next" : "back";
}
