/** The calendar's months dragged sideways: which month a drag settles on. `components/admin/library/calendar/MonthSwipe.tsx` moves them. */

/** Letting go past this share of the width turns the month. */
const TURN_SHARE = 1 / 3;
/** A flick at this speed turns it from much less. */
const FLICK_PX_PER_MS = 0.4;
/** Shorter than this is a tap that slipped, however fast it was. */
const FLICK_MIN_PX = 20;

export type MonthStep = -1 | 0 | 1;

/** The months to move by for a drag that went `dx` and let go at `velocity` (px per ms): dragging the month away shows the next one. */
export function monthStep(dx: number, width: number, velocity: number): MonthStep {
  const towards: MonthStep = dx < 0 ? 1 : -1;
  if (Math.abs(dx) > FLICK_MIN_PX && Math.abs(velocity) >= FLICK_PX_PER_MS) return Math.sign(velocity) === Math.sign(dx) ? towards : 0;
  return Math.abs(dx) >= width * TURN_SHARE ? towards : 0;
}
