/**
 * Going on where the reader stopped: a link that promises it ("Resume") says so as it is followed, and `ScrollMemory` takes the new page
 * there. Any other link to the same article opens it at its beginning, which then offers the way on (`PhoneReader`).
 */

import { READ_PERCENT, readHistory } from "./readHistory";
import type { Place } from "./scrollMemory";

let asked: string | null = null;

/** Called as a link to `slug` is followed. */
export function resumeReading(slug: string): void {
  asked = slug;
}

/** Where the reader stopped in `slug`, or null when they have not started it or have finished it. */
export function readingPlace(slug: string): Place | null {
  const entry = readHistory()[slug];
  if (!entry || entry.percent <= 0 || entry.percent >= READ_PERCENT) return null;
  return entry.place ?? { y: 0, share: entry.percent / 100 };
}

/** The place in the page now opening, if a link asked to go on there. */
export function takeResume(slug: string | null): Place | null {
  const resumes = asked !== null && asked === slug;
  asked = null;
  return resumes ? readingPlace(slug) : null;
}
