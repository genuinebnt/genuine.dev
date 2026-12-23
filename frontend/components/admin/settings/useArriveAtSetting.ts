"use client";

import { useEffect } from "react";
import { headingOf, READER_MOVES } from "../../../lib/arriveAt";

/** Long enough for a section's values to load; after that the owner has started reading and the page stays where it is. */
const WAIT_MS = 4000;

/**
 * Brings the setting or panel named in the address (`#set-text-size`, `#quality`) into view when its section opens, or when a link on the
 * page names another, and keeps it there while what is above it still loads, until the owner moves the page. A section draws its rows only
 * once it has their values, so the browser looks for the row before it is there and gives up; one in a closed group or another tab it
 * cannot show at all.
 */
export function useArriveAtSetting() {
  useEffect(() => {
    let leave = arrive();
    const again = () => {
      leave();
      leave = arrive();
    };
    window.addEventListener("hashchange", again);
    return () => {
      window.removeEventListener("hashchange", again);
      leave();
    };
  }, []);
}

/** Goes to what the address names, as soon as it is drawn. Returns what stops it. */
function arrive(): () => void {
  const id = headingOf(window.location.hash);
  if (!id) return () => {};
  const show = () => {
    const row = document.getElementById(id);
    if (!row) return;
    const tab = row.closest('[role="tabpanel"][hidden]')?.getAttribute("aria-labelledby");
    // The observer sees the tab open, and comes back here.
    if (tab) return document.getElementById(tab)?.click();
    const group = row.closest("details");
    if (group && !group.open) {
      // While the group unfolds the page is still too short to scroll that far.
      group.open = true;
      void Promise.allSettled(group.getAnimations({ subtree: true }).map((unfolding) => unfolding.finished)).then(() => row.scrollIntoView());
    } else {
      row.scrollIntoView();
    }
  };
  const drawn = new MutationObserver(show);
  const timer = window.setTimeout(() => stop(), WAIT_MS);
  const stop = () => {
    drawn.disconnect();
    window.clearTimeout(timer);
    for (const moves of READER_MOVES) window.removeEventListener(moves, stop);
  };
  for (const moves of READER_MOVES) window.addEventListener(moves, stop, { passive: true });
  drawn.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden"] });
  show();
  return stop;
}
