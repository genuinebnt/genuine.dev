"use client";

import { useEffect, type RefObject } from "react";

const FOCUSABLE = 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';

/**
 * Keeps Tab and Shift+Tab inside `container` while it is mounted, so a modal dialog can't be
 * walked out of with the keyboard. Escape and initial focus stay with the dialog.
 * `active` is for a dialog that stays mounted when closed. Ported from anneal's `useDialog`.
 */
export function useFocusTrap(container: RefObject<HTMLElement | null>, active = true) {
  useEffect(() => {
    if (!active) return;
    const onKey = (event: KeyboardEvent) => {
      const root = container.current;
      if (event.key !== "Tab" || !root) return;
      // Focus in a dialog opened above this one belongs to that dialog's own trap.
      const focused = document.activeElement;
      if (focused && focused !== document.body && !root.contains(focused)) return;
      const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((element) => element.offsetParent !== null);
      // Nothing to stop at: Tab must still not walk out to the page behind.
      if (items.length === 0) return event.preventDefault();
      const at = items.indexOf(focused as HTMLElement);
      if (event.shiftKey && at <= 0) {
        event.preventDefault();
        items[items.length - 1].focus();
      } else if (!event.shiftKey && at === items.length - 1) {
        event.preventDefault();
        items[0].focus();
      }
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [container, active]);
}
