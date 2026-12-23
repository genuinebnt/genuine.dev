"use client";

import { useEffect, useRef } from "react";

/**
 * Keeps a rail's height in `--rail-h`, so one taller than the window can stick by its end instead of its start (`_settings.scss`).
 * Held by its start, what does not fit would only be reached at the very end of the page.
 */
export function useRailHeight<Rail extends HTMLElement>() {
  const ref = useRef<Rail>(null);
  useEffect(() => {
    const rail = ref.current;
    if (!rail) return;
    const measured = new ResizeObserver(() => rail.style.setProperty("--rail-h", `${rail.offsetHeight}px`));
    measured.observe(rail);
    return () => measured.disconnect();
  }, []);
  return ref;
}
