"use client";

import { useEffect } from "react";
import { nextScrollDirection, type ScrollDirection } from "../../lib/scrollDirection";
import { useReadingPrefs } from "./useReadingPrefs";

/**
 * Ambient reading: while it is on, the page says which way it is being scrolled
 * (`html[data-ambient-scroll]`) so the chrome can fade further on the way down and come back
 * on the way up. The dimming itself is CSS (`html.ambient`).
 */
export function AmbientReading() {
  const { ambient } = useReadingPrefs();

  useEffect(() => {
    const root = document.documentElement;
    if (!ambient) return;
    let direction: ScrollDirection = "up";
    let last = window.scrollY;
    const onScroll = () => {
      const now = window.scrollY;
      direction = nextScrollDirection(direction, last, now);
      if (Math.abs(now - last) > 6) last = now;
      root.dataset.ambientScroll = direction;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      delete root.dataset.ambientScroll;
    };
  }, [ambient]);

  return null;
}
