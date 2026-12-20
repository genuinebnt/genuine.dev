"use client";

import { useEffect } from "react";
import { stepChromeAway } from "../../lib/chromeAway";
import type { ScrollDirection } from "../../lib/scrollDirection";

/**
 * While `active` (a reading page), writes `html[data-chrome="away"]` as the reader scrolls down and clears it on the way
 * up, so the header can slide out of the text's way; the stylesheet does the sliding.
 */
export function useChromeAway(active: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    if (!active) return;
    let direction: ScrollDirection = "up";
    let last = window.scrollY;
    let frame = 0;
    const sample = () => {
      frame = 0;
      const now = window.scrollY;
      const step = stepChromeAway(direction, last, now);
      direction = step.direction;
      // Small moves are jitter: keep the old reference so a slow drag still adds up to a real one.
      if (Math.abs(now - last) > 6) last = now;
      if (step.away) root.dataset.chrome = "away";
      else delete root.dataset.chrome;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(sample);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
      delete root.dataset.chrome;
    };
  }, [active]);
}
