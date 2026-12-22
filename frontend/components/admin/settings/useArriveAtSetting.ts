"use client";

import { useEffect } from "react";
import { headingOf, READER_MOVES } from "../../../lib/arriveAt";

/** Long enough for a section's values to load; after that the owner has started reading and the page stays where it is. */
const WAIT_MS = 4000;

/**
 * Brings the setting or panel named in the address (`#set-text-size`, `#quality`) into view when its section opens, and keeps it there
 * while what is above it still loads, until the owner moves the page. A section draws its rows only once it has their values, so the
 * browser looks for the row before it is there and gives up.
 */
export function useArriveAtSetting() {
  useEffect(() => {
    const id = headingOf(window.location.hash);
    if (!id) return;
    const arrive = () => {
      const row = document.getElementById(id);
      const group = row?.closest("details");
      if (group && !group.open) {
        // While the group unfolds the page is still too short to scroll that far.
        group.open = true;
        void Promise.allSettled(group.getAnimations({ subtree: true }).map((unfolding) => unfolding.finished)).then(() => row?.scrollIntoView());
      } else {
        row?.scrollIntoView();
      }
    };
    const drawn = new MutationObserver(arrive);
    const timer = window.setTimeout(() => stop(), WAIT_MS);
    const stop = () => {
      drawn.disconnect();
      window.clearTimeout(timer);
      for (const moves of READER_MOVES) window.removeEventListener(moves, stop);
    };
    for (const moves of READER_MOVES) window.addEventListener(moves, stop, { passive: true });
    drawn.observe(document.body, { childList: true, subtree: true });
    arrive();
    return stop;
  }, []);
}
