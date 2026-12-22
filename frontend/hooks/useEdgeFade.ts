"use client";

import { useEffect, type RefObject } from "react";
import { fadeEdges, type FadeAxis } from "../lib/edgeFade";

/**
 * Fades the edges of a scrolling strip or list while there is more past them; see `lib/edgeFade.ts`. `scrolls` is false where a wider
 * screen shows the same strip in a way that does not scroll.
 */
export function useEdgeFade(ref: RefObject<HTMLElement | null>, axis: FadeAxis, scrolls = true) {
  useEffect(() => (scrolls && ref.current ? fadeEdges(ref.current, axis) : undefined), [ref, axis, scrolls]);
}
