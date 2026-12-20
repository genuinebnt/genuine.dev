"use client";

import { useEffect, type RefObject } from "react";

/**
 * Pauses the looping animations inside `ref` while it is off screen or the tab is hidden (M172), so a cover
 * loop, the graph pulse or a jobs ring costs nothing nobody can see. It only sets `data-loop-paused`; the
 * stylesheet (`_motion.scss`) holds the pause. Pass `active = false` for a loop that is not running.
 */
export function useLoopPause(ref: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    const element = ref.current;
    if (!element || !active) return;
    let onScreen = true;
    const apply = () => element.toggleAttribute("data-loop-paused", !onScreen || document.hidden);
    const observer = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      apply();
    });
    observer.observe(element);
    document.addEventListener("visibilitychange", apply);
    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", apply);
      element.removeAttribute("data-loop-paused");
    };
  }, [ref, active]);
}
