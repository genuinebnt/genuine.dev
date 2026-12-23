"use client";

import { useEffect } from "react";
import { stepChromeAway } from "../../lib/chromeAway";
import { followPage } from "../../lib/pageFrame";
import { slideUnderHeader } from "../../lib/slideUnderHeader";
import type { ScrollDirection } from "../../lib/scrollDirection";

/** How long the bars may keep a compositor layer after they move: the slide, plus a frame. */
const SETTLE_MS = 260;

/**
 * While `active`, writes `html[data-chrome="away"]` as the reader scrolls down and clears it on the way up, so the
 * header and the phone dock can slide out of the way; the stylesheet does the sliding, on `transform` alone.
 * It follows the page with everyone else (`followPage`), and `html[data-chrome-moving]` (which grants the
 * bars a compositor layer) is on only while they move.
 */
export function useChromeAway(active: boolean) {
  useEffect(() => {
    const root = document.documentElement;
    if (!active) return;
    let direction: ScrollDirection = "up";
    let last = window.scrollY;
    let settle = 0;
    const stop = followPage(() => null, (_, { top: now, most }) => {
      const step = stepChromeAway(direction, last, now, most);
      direction = step.direction;
      // Small moves are jitter: keep the old reference so a slow drag still adds up to a real one.
      if (Math.abs(now - last) > 6) last = now;
      if (step.away === (root.dataset.chrome === "away")) return;
      root.dataset.chromeMoving = "true";
      window.clearTimeout(settle);
      settle = window.setTimeout(() => delete root.dataset.chromeMoving, SETTLE_MS);
      slideUnderHeader(() => {
        if (step.away) root.dataset.chrome = "away";
        else delete root.dataset.chrome;
      });
    });
    return () => {
      stop();
      window.clearTimeout(settle);
      delete root.dataset.chrome;
      delete root.dataset.chromeMoving;
    };
  }, [active]);
}
