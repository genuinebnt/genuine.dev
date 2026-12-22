/** The pull that closes a bottom sheet: its decisions, apart from the DOM. `components/ui/Sheet.tsx` moves the sheet. */

/** How far down a sheet must be pulled before letting go closes it. */
export const CLOSE_DISTANCE_PX = 110;
/** A flick at this speed closes it from much less. */
export const CLOSE_VELOCITY_PX_PER_MS = 0.6;
/** Shorter than this is a tap that slipped, however fast it was. */
const FLICK_MIN_PX = 24;
/** Only the end of the pull is a flick: a finger that rested and then let go was not moving. */
const VELOCITY_WINDOW_MS = 100;

export type PullSample = { readonly y: number; readonly at: number };

/** The samples still recent enough to measure speed from, with `next` added. */
export function withSample(samples: readonly PullSample[], next: PullSample): PullSample[] {
  return [...samples.filter((sample) => next.at - sample.at <= VELOCITY_WINDOW_MS), next];
}

/** How fast the finger was moving when it let go at `now`, in px per ms; down is positive. */
export function releaseVelocity(samples: readonly PullSample[], now: number): number {
  const recent = samples.filter((sample) => now - sample.at <= VELOCITY_WINDOW_MS);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  return (last.y - first.y) / Math.max(1, last.at - first.at);
}

/** Whether letting go `distance` px down at `velocity` closes the sheet. A finger already on its way back up keeps it open. */
export function shouldClose(distance: number, velocity: number): boolean {
  if (velocity <= -CLOSE_VELOCITY_PX_PER_MS) return false;
  return distance >= CLOSE_DISTANCE_PX || (distance > FLICK_MIN_PX && velocity >= CLOSE_VELOCITY_PX_PER_MS);
}
