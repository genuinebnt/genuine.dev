/** How far a finger must travel sideways before it counts as a swipe. */
export const SWIPE_MIN_DISTANCE_PX = 72;
/** A swipe must start this close to a screen edge, so scrolling a code block sideways is never taken for one. */
export const SWIPE_EDGE_PX = 28;
/** Sideways travel must beat vertical travel by this factor, or the reader was scrolling. */
const SWIPE_DOMINANCE = 1.8;

export type Swipe = "previous" | "next";

/**
 * Reads a finished touch as a swipe between neighbouring parts. A swipe from the left edge
 * to the right goes back; from the right edge to the left goes forward, as with the browser's own back gesture.
 */
export function swipeBetweenParts(
  start: { x: number; y: number },
  end: { x: number; y: number },
  screenWidth: number,
): Swipe | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  if (Math.abs(dx) < SWIPE_MIN_DISTANCE_PX || Math.abs(dx) < Math.abs(dy) * SWIPE_DOMINANCE) return null;
  if (dx > 0 && start.x <= SWIPE_EDGE_PX) return "previous";
  if (dx < 0 && start.x >= screenWidth - SWIPE_EDGE_PX) return "next";
  return null;
}
