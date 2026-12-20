"use client";

import { useEffect } from "react";

/** Surfaces that follow the visible area right now; the variables go when the last one lets go. */
let followers = 0;

function publish(viewport: VisualViewport) {
  const root = document.documentElement.style;
  root.setProperty("--vv-top", `${viewport.offsetTop}px`);
  root.setProperty("--vv-height", `${viewport.height}px`);
}

/**
 * Publishes the visual viewport's top and height as `--vv-top` / `--vv-height` on the root while
 * `active`. A phone's on-screen keyboard shrinks the visual viewport but not `100dvh` (iOS), so a
 * surface that must stay above the keyboard (the editor, the search palette, a sheet with a field)
 * sizes itself by these: `height: var(--vv-height, 100dvh)`. Shared, so every such surface reads
 * one measurement and the variables stay set until the last of them closes.
 */
export function useVisualViewport(active = true) {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!active || !viewport) return;
    followers += 1;
    const update = () => publish(viewport);
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      followers -= 1;
      if (followers === 0) {
        document.documentElement.style.removeProperty("--vv-top");
        document.documentElement.style.removeProperty("--vv-height");
      }
    };
  }, [active]);
}
