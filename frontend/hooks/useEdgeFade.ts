"use client";

import { useEffect, type RefObject } from "react";
import { fadeEdges, type FadeAxis } from "../lib/edgeFade";

/** Fades the edges of a scrolling strip or list while there is more past them; see `lib/edgeFade.ts`. */
export function useEdgeFade(ref: RefObject<HTMLElement | null>, axis: FadeAxis) {
  useEffect(() => (ref.current ? fadeEdges(ref.current, axis) : undefined), [ref, axis]);
}
