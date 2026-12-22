/** The pull that closes a bottom sheet: its decisions, apart from the DOM. `components/ui/Sheet.tsx` moves the sheet. */

/** How far down a sheet must be pulled before letting go closes it. */
export const CLOSE_DISTANCE_PX = 110;
/** A flick at this speed closes it from much less. */
export const CLOSE_VELOCITY_PX_PER_MS = 0.6;
/** Shorter than this is a tap that slipped, however fast it was. */
const FLICK_MIN_PX = 24;

/** Whether letting go `distance` px down at `velocity` closes the sheet. A finger already on its way back up keeps it open. */
export function shouldClose(distance: number, velocity: number): boolean {
  if (velocity <= -CLOSE_VELOCITY_PX_PER_MS) return false;
  return distance >= CLOSE_DISTANCE_PX || (distance > FLICK_MIN_PX && velocity >= CLOSE_VELOCITY_PX_PER_MS);
}
