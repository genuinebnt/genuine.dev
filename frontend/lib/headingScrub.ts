/**
 * The heading scrubber (M261): hold the right edge of a long post and drag, and the heading under the finger shows,
 * like the date scrubber in Photos. The finger's height along the edge stands for how far down the page it is.
 */

/** Headings fewer than this make a post short enough to scroll. */
export const MIN_HEADINGS = 3;

/** How long a finger must rest on the edge before it scrubs instead of scrolling. */
export const HOLD_MS = 320;

/**
 * The heading to show for a finger `fraction` (0 to 1) of the way down the edge: the last one that has started by
 * the time the page has scrolled that far. `tops` are the headings' offsets from the top of the page.
 */
export function headingAtFraction(fraction: number, tops: readonly number[], scrollMax: number, line: number): number {
  const y = Math.min(1, Math.max(0, fraction)) * scrollMax + line;
  let index = 0;
  tops.forEach((top, i) => {
    if (top <= y) index = i;
  });
  return index;
}

/** The finger's place along the track as 0 to 1. */
export function fractionOf(clientY: number, trackTop: number, trackHeight: number): number {
  if (trackHeight <= 0) return 0;
  return Math.min(1, Math.max(0, (clientY - trackTop) / trackHeight));
}
