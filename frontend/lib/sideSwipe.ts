/** A page dragged sideways to the one beside it: the decisions, apart from the DOM. `hooks/useSideSwipe.ts` follows the finger. */

/** Letting go past this share of the way settles on the other side. */
const SETTLE_SHARE = 0.4;
/** A flick at this speed settles there from much less. */
const FLICK_PX_PER_MS = 0.35;
/** Shorter than this is a tap that slipped, however fast it was. */
const FLICK_MIN_PX = 16;
/** Past the last place the page gives a little under the finger and then holds. */
const GIVE = 0.55;

/** Where a finger that has gone `past` px beyond the last place leaves the page, never further than `GIVE` of `room`. */
export function rubberBand(past: number, room: number): number {
  const far = Math.abs(past);
  return (Math.sign(past) * (far * GIVE * room)) / (room + GIVE * far);
}

/** `at` held between `min` and `max`, giving a little past either. */
export function heldBetween(at: number, min: number, max: number, room: number): number {
  if (at < min) return min + rubberBand(at - min, room);
  if (at > max) return max + rubberBand(at - max, room);
  return at;
}

/**
 * Which of the resting places in `stops` (ascending) a drag settles on: the one it started from, or its neighbour on the side
 * it went when it went far or fast enough. A finger already on its way back stays.
 */
export function settleOn(stops: readonly number[], from: number, at: number, velocity: number): number {
  const start = stops.indexOf(from);
  const went = at - from;
  const next = stops[start + Math.sign(went)];
  if (next === undefined || went === 0) return from;
  const forward = velocity * Math.sign(went);
  if (forward <= -FLICK_PX_PER_MS) return from;
  const far = Math.abs(went) >= Math.abs(next - from) * SETTLE_SHARE;
  const flicked = Math.abs(went) > FLICK_MIN_PX && forward >= FLICK_PX_PER_MS;
  return far || flicked ? next : from;
}
