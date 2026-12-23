"use client";

import { useEffect } from "react";
import { announceBox } from "../lib/festival/boxes";

/**
 * Where a festival's drawings lie inside a box that moves by itself: the header, a rail that stays put, a deck under a finger, what opens
 * over the page. They go with the box, and nothing in a box that brings no layer is dressed. It comes last in the box, which needs a
 * position of its own. `behind` is for what goes behind the box's words; the box is then a stacking context.
 *
 * Drawings may arrive before React has taken up the server's page. The empty `dangerouslySetInnerHTML` says that what is inside is not
 * React's, so it neither counts them as a page that came out different nor clears them.
 */
export function FestivalLayer({ behind = false }: { behind?: boolean }) {
  useEffect(() => {
    announceBox();
    return announceBox;
  }, []);
  return <div className={behind ? "fest-behind" : "fest-layer"} aria-hidden="true" suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />;
}
