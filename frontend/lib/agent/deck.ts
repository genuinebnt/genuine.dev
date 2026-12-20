/** What letting go of a deck card means (board 28, M279): right applies, left dismisses, up keeps it for later. */
export type Verdict = "apply" | "dismiss" | "later";

/** How far a card must travel, as a share of its width (or height, going up), before letting go decides. */
const DISTANCE_SHARE = 0.32;
const FLICK_PX_PER_MS = 0.55;
const FLICK_MIN_PX = 28;

/**
 * The verdict for a card let go after moving `dx`, `dy` px in `elapsedMs`, or null when it should spring back. The larger
 * movement wins, so a diagonal drag does the one thing it mostly looks like; a short fast flick counts as a long drag.
 */
export function verdictOf(dx: number, dy: number, elapsedMs: number, width: number): Verdict | null {
  const up = -dy > Math.abs(dx);
  const travelled = up ? -dy : Math.abs(dx);
  const far = travelled >= Math.max(60, width * DISTANCE_SHARE);
  const flick = travelled >= FLICK_MIN_PX && travelled / Math.max(1, elapsedMs) >= FLICK_PX_PER_MS;
  if (!far && !flick) return null;
  if (up) return "later";
  return dx > 0 ? "apply" : "dismiss";
}

/** The stamp a card shows while it is dragged, so the owner sees what letting go will do. */
export function leaningTo(dx: number, dy: number): Verdict | null {
  if (-dy > Math.abs(dx) && -dy > 24) return "later";
  if (Math.abs(dx) > 24) return dx > 0 ? "apply" : "dismiss";
  return null;
}

/** The key that decides a card, for a keyboard with no swipe. */
export function verdictForKey(key: string): Verdict | null {
  if (key === "ArrowRight") return "apply";
  if (key === "ArrowLeft") return "dismiss";
  if (key === "ArrowUp") return "later";
  return null;
}

/** The order after the top card was put off: it goes to the back. */
export function putOff<T>(order: readonly T[]): T[] {
  return order.length < 2 ? [...order] : [...order.slice(1), order[0]];
}

/** The order once a card is answered. */
export function answered<T>(order: readonly T[], done: T): T[] {
  return order.filter((item) => item !== done);
}
