/**
 * Where a reader is in a post's outline: which section they're in and which they've
 * passed. Pure, so the contents rail and the J/K shortcuts agree and it can be tested
 * without a browser.
 */

export type SectionState = "read" | "on" | "ahead";

/**
 * The section a reader is in is the last one whose heading has scrolled up past
 * `readingLine` (a fixed distance below the header); every section before it is read.
 * Before the first heading nothing is current.
 */
export function currentSection(headingTops: number[], readingLine: number): number {
  let current = -1;
  headingTops.forEach((top, i) => {
    if (top <= readingLine) current = i;
  });
  return current;
}

export function sectionStates(count: number, current: number): SectionState[] {
  return Array.from({ length: count }, (_, i) => (i < current ? "read" : i === current ? "on" : "ahead"));
}

/** The section J (+1) or K (−1) moves to, or null at either end. */
export function stepSection(current: number, delta: 1 | -1, count: number): number | null {
  const next = current + delta;
  return next >= 0 && next < count ? next : null;
}

/** Minutes still to read, to the nearest minute; never 0 until the post is finished. */
export function minutesLeft(readingMin: number, progressPercent: number): number {
  if (progressPercent >= 100) return 0;
  return Math.max(1, Math.round(readingMin * (1 - progressPercent / 100)));
}

/** What is left to read, in words: "4 min left", and "Done" at the end. */
export function timeLeft(readingMin: number, progressPercent: number): string {
  const minutes = minutesLeft(readingMin, progressPercent);
  return minutes === 0 ? "Done" : `${minutes} min left`;
}
