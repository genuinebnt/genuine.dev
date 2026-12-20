/**
 * The press-and-drag gesture on a nav bar (M109): hold the selection pill, or press and move sideways, and it lifts
 * and follows the finger or mouse; letting go on a tab goes there. These are its decisions, apart from the DOM.
 */

/** How long a press must be held, without moving, before it becomes a drag. */
export const HOLD_MS = 260;
/** How far a press may move sideways before it becomes a drag without waiting. */
export const MOVE_PX = 8;
/** How far above or below the bar the pointer may go before letting go cancels the drag. */
export const CANCEL_PX = 56;

export type Press = { heldMs: number; dx: number; dy: number };

/** A press becomes a drag after a hold, or at once when it moves mostly sideways; mostly vertical movement is a scroll. */
export function startsDrag({ heldMs, dx, dy }: Press): boolean {
  if (Math.abs(dx) >= MOVE_PX && Math.abs(dx) > Math.abs(dy)) return true;
  return heldMs >= HOLD_MS && Math.abs(dx) < MOVE_PX && Math.abs(dy) < MOVE_PX;
}

/** Whether a press that moves this far has become a scroll and should not turn into a drag later. */
export function isScroll({ dx, dy }: Pick<Press, "dx" | "dy">): boolean {
  return Math.abs(dy) >= MOVE_PX && Math.abs(dy) > Math.abs(dx);
}

export type Span = { left: number; right: number };

/** The tab the pointer is over, or the nearest one when it is in a gap or past either end. */
export function tabAt(spans: Span[], x: number): number {
  let best = -1;
  let bestDistance = Infinity;
  spans.forEach((span, index) => {
    const distance = x < span.left ? span.left - x : x > span.right ? x - span.right : 0;
    if (distance < bestDistance) {
      best = index;
      bestDistance = distance;
    }
  });
  return best;
}

/** Whether the pointer has left the bar far enough that letting go cancels. */
export function leftBar(y: number, bar: { top: number; bottom: number }): boolean {
  return y < bar.top - CANCEL_PX || y > bar.bottom + CANCEL_PX;
}
