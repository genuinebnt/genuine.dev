"use client";

import { useEffect, useRef, type RefObject } from "react";
import { isWithin, onOutsidePress } from "../lib/outsidePress";

/**
 * Closes what `open` shows on a press outside it and on Escape: for anything that lies over the page without a scrim
 * (one with a scrim uses `Scrim`, one hung off a button `useFloatingMenu`). `inside` is the element that holds both the
 * popup and its button, or says itself what counts as inside.
 */
export function useDismiss(open: boolean, inside: RefObject<Element | null> | ((target: Element) => boolean), onClose: () => void): void {
  const latest = useRef({ inside, onClose });
  useEffect(() => {
    latest.current = { inside, onClose };
  });
  useEffect(() => {
    if (!open) return;
    const holds = (target: Element) => {
      const { inside } = latest.current;
      return typeof inside === "function" ? inside(target) : isWithin(inside.current, target);
    };
    const stop = onOutsidePress(holds, () => latest.current.onClose());
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.defaultPrevented) latest.current.onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      stop();
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
}
