/** How fast a dragged thing was going when the finger let go, shared by what is pulled (a sheet) and what is swiped (the calendar's months). */

/** Only the end of a drag is a flick: a finger that rested and then let go was not moving. */
const VELOCITY_WINDOW_MS = 100;

/** Where the finger was along the drag's one axis, in px, and when. */
export type DragSample = { readonly px: number; readonly at: number };

/** The samples still recent enough to measure speed from, with `next` added. */
export function withSample(samples: readonly DragSample[], next: DragSample): DragSample[] {
  return [...samples.filter((sample) => next.at - sample.at <= VELOCITY_WINDOW_MS), next];
}

/** How fast the finger was moving when it let go at `now`, in px per ms along the axis. */
export function releaseVelocity(samples: readonly DragSample[], now: number): number {
  const recent = samples.filter((sample) => now - sample.at <= VELOCITY_WINDOW_MS);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  return (last.px - first.px) / Math.max(1, last.at - first.at);
}
