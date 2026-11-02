"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { placeMenu, type MenuPlacement } from "@/lib/select";

/**
 * Positions a portalled popover against its trigger and closes it on outside press or Escape.
 * Escape is caught in the capture phase so it closes only the popover, never a dialog around it.
 * `measureKey` re-measures when the popover's content changes size.
 */
export function useFloatingMenu({
  open,
  triggerRef,
  menuRef,
  onClose,
  minWidth = 0,
  measureKey,
}: {
  open: boolean;
  triggerRef: RefObject<HTMLElement | null>;
  menuRef: RefObject<HTMLElement | null>;
  onClose: (returnFocus: boolean) => void;
  minWidth?: number;
  measureKey?: unknown;
}): MenuPlacement | null {
  const [placement, setPlacement] = useState<MenuPlacement | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const place = useCallback(() => {
    const trigger = triggerRef.current?.getBoundingClientRect();
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    setPlacement(
      placeMenu({ trigger, viewport: { width: window.innerWidth, height: window.innerHeight }, naturalHeight: menu.scrollHeight, minWidth }),
    );
  }, [triggerRef, menuRef, minWidth]);

  // Measure before paint so the popover never flashes at the wrong spot.
  useLayoutEffect(() => {
    if (open) place();
    else setPlacement(null);
  }, [open, place, measureKey]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target)) onCloseRef.current(false);
    };
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCloseRef.current(true);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onEscape, true);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onEscape, true);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open, place, menuRef, triggerRef]);

  return placement;
}
