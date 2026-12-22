"use client";

import { useEffect } from "react";

/** Long enough for a section's values to load; after that the owner has started reading and the page stays where it is. */
const WAIT_MS = 4000;

/**
 * Brings the setting named in the address (`#set-text-size`) into view when its section opens. A section draws its rows only once it
 * has their values, so the browser looks for the row before it is there and gives up.
 */
export function useArriveAtSetting() {
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (!id.startsWith("set-")) return;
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
      return row !== null;
    };
    if (arrive()) return;
    const drawn = new MutationObserver(() => arrive() && stop());
    const timer = window.setTimeout(() => stop(), WAIT_MS);
    const stop = () => {
      drawn.disconnect();
      window.clearTimeout(timer);
    };
    drawn.observe(document.body, { childList: true, subtree: true });
    return stop;
  }, []);
}
