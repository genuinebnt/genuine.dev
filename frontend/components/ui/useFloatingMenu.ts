"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { flushSync } from "react-dom";
import { useLayer } from "@/hooks/useLayer";
import { usePhone } from "@/lib/phone";
import { placeMenu, type MenuPlacement } from "@/lib/select";
import { isWithin, onOutsidePress } from "@/lib/outsidePress";

interface FloatingOptions {
  open: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLElement | null>;
  onClose: (returnFocus: boolean) => void;
  minWidth?: number;
  measureKey?: unknown;
}

/**
 * Positions a portalled popover against its trigger and closes it on outside press or Escape.
 * Escape is caught in the capture phase so it closes only the popover, never a dialog around it.
 * `measureKey` re-measures when the popover's content changes size.
 */
export function useFloatingPlacement({ open, triggerRef, menuRef, onClose, minWidth = 0, measureKey }: FloatingOptions): MenuPlacement | null {
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  /** Where the trigger was when the menu was last put somewhere. */
  const placedAt = useRef<DOMRect | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const place = useCallback(() => {
    const trigger = triggerRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    placedAt.current = trigger;
    // Measured at the width it will have: words that wrap there make it taller than it is on its own.
    const heightAt = (width: number) => {
      const own = menu.style.width;
      menu.style.width = `${width}px`;
      const height = menu.scrollHeight;
      menu.style.width = own;
      return height;
    };
    setPlacement(placeMenu({ trigger, viewport: { width: window.innerWidth, height: window.innerHeight }, heightAt, minWidth }));
  }, [triggerRef, menuRef, minWidth]);

  // Measure before paint so the popover never flashes at the wrong spot.
  useLayoutEffect(() => {
    if (open) place();
    else setPlacement(null);
  }, [open, place, measureKey]);

  useEffect(() => {
    if (!open) return;
    // The Escape that closes a popover opened from inside this one (the calendar of a date field) is that one's own.
    const holdsOpenPopover = () => Boolean(menuRef.current?.querySelector("[aria-haspopup][aria-expanded=true]"));
    const inside = (target: Element) => isWithin(menuRef.current, target) || Boolean(triggerRef.current?.contains(target));
    const stop = onOutsidePress(inside, () => onCloseRef.current(false));
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || holdsOpenPopover()) return;
      event.stopPropagation();
      onCloseRef.current(true);
    };
    // Carried, not placed anew: the other side may have more room now, and the menu would jump over its button.
    const follow = () => {
      const was = placedAt.current;
      const now = triggerRef.current?.getBoundingClientRect();
      if (!was || !now) return;
      const [across, down] = [now.left - was.left, now.top - was.top];
      if (across === 0 && down === 0) return;
      placedAt.current = now;
      // Drawn at once: a frame later the menu would trail behind its button.
      flushSync(() => setPlacement((current) => current && { ...current, left: current.left + across, top: current.top + down }));
    };
    document.addEventListener("keydown", onEscape, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", follow, true);
    return () => {
      stop();
      document.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", follow, true);
    };
  }, [open, place, menuRef, triggerRef]);

  return placement;
}

/**
 * A menu someone opened: placed and dismissed like any popover, and on a phone Back closes it instead of leaving the page. Suggestions
 * that come and go while typing use `useFloatingPlacement` alone, or every word typed would add to the history.
 * `leave` closes the menu; await it before a choice that may navigate.
 */
export function useFloatingMenu(options: FloatingOptions): { placement: MenuPlacement | null; leave: () => Promise<void> } {
  const placement = useFloatingPlacement(options);
  const phone = usePhone();
  const leave = useLayer(options.open && phone, () => options.onClose(true));
  return { placement, leave };
}
