"use client";

import { use, type ReactNode } from "react";
import { untilSlow } from "../../lib/navMotion";

/**
 * Around the loading skeleton of an admin page (public ones: `useSlowPage`): while it suspends, React leaves the page one came from in place, and goes straight to the next one
 * if that arrives first. A skeleton that shows for a moment costs far longer than the moment: React keeps it for 300 ms at least, and
 * the change of pages is then animated twice.
 */
export default function OnceSlow({ children }: { children: ReactNode }) {
  // A page opened from outside has nothing to leave in place.
  const slow = typeof window === "undefined" ? null : untilSlow();
  if (slow) use(slow);
  return children;
}
