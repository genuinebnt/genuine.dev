"use client";

import { useEffect, type RefObject } from "react";

/** Keeps `--vv-top` and `--vv-height` on `element` at the visible area's top and height until the returned function is called. */
function follow(viewport: VisualViewport, element: HTMLElement): () => void {
  const update = () => {
    // Both are read before either is written: a read after a write makes the browser restyle what the write touched, at once.
    const { offsetTop, height } = viewport;
    element.style.setProperty("--vv-top", `${offsetTop}px`);
    element.style.setProperty("--vv-height", `${height}px`);
  };
  update();
  viewport.addEventListener("resize", update);
  viewport.addEventListener("scroll", update);
  return () => {
    viewport.removeEventListener("resize", update);
    viewport.removeEventListener("scroll", update);
    element.style.removeProperty("--vv-top");
    element.style.removeProperty("--vv-height");
  };
}

/**
 * Publishes the visual viewport's top and height as `--vv-top` / `--vv-height` while `active`. A phone's on-screen keyboard
 * shrinks the visual viewport but not `100dvh` (iOS), so a surface that must stay above the keyboard (the editor, a sheet with a
 * field) sizes itself by these: `height: var(--vv-height, 100dvh)`.
 *
 * They go on `surface`. Every element below inherits them, so on the root each change restyles the whole page: only a surface that
 * is the page, the editor, leaves `surface` out.
 */
export function useVisualViewport(active = true, surface?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const element = surface ? surface.current : document.documentElement;
    if (!active || !window.visualViewport || !element) return;
    return follow(window.visualViewport, element);
  }, [active, surface]);
}
