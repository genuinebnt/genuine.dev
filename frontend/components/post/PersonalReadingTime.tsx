"use client";

import { usePersonalMinutes } from "../../lib/useReadingPace";

/** "~5 min for you" beside the stock estimate, once this browser has learned the reader's pace (ReaderPlus board). */
export function PersonalReadingTime({ readingMin }: { readingMin: number }) {
  const minutes = usePersonalMinutes(readingMin);
  if (minutes === null || minutes === readingMin) return null;
  return <span className="mine">~{minutes} min for you</span>;
}
