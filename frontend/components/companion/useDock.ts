"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import { DEFAULT_SIDE, dragStarted, nearestSide, readSide, sideForKey, writeSide, type DockSide } from "../../lib/companion/dock";
import { motionIsReduced } from "../../lib/motion";

/** How long the pill takes to settle into its corner. A duration, so it feels the same at any refresh rate. */
const SETTLE_MS = 320;

/**
 * Lets the reading pill be moved between the two bottom corners by dragging its button, with the arrow keys
 * while the button has focus, or with `moveTo`. It slides into the corner it lands in and remembers the choice.
 */
export function useDock(wrap: RefObject<HTMLElement | null>) {
  const [side, setSide] = useState<DockSide>(DEFAULT_SIDE);
  const [dragging, setDragging] = useState(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const swallowClick = useRef(false);
  // Where the pill was on screen when it was let go, so the slide starts from there.
  const settleFrom = useRef<DOMRect | null>(null);

  useEffect(() => setSide(readSide()), []);

  useLayoutEffect(() => {
    const el = wrap.current;
    const from = settleFrom.current;
    settleFrom.current = null;
    if (!el || !from) return;
    const to = el.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (motionIsReduced() || (dx === 0 && dy === 0)) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: SETTLE_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, [side, wrap]);

  function moveTo(next: DockSide) {
    const el = wrap.current;
    if (el) {
      settleFrom.current = el.getBoundingClientRect();
      el.style.transform = "";
    }
    setSide(next);
    writeSide(next);
  }

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      if (e.button !== 0) return;
      origin.current = { x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const start = origin.current;
      const el = wrap.current;
      if (!start || !el) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!dragging && !dragStarted(dx, dy)) return;
      if (!dragging) setDragging(true);
      el.style.transform = `translate(${dx}px, ${dy}px)`;
    },
    onPointerUp(e: PointerEvent<HTMLElement>) {
      if (!origin.current) return;
      origin.current = null;
      if (!dragging) return;
      setDragging(false);
      swallowClick.current = true;
      moveTo(nearestSide(e.clientX, window.innerWidth));
    },
    onPointerCancel() {
      origin.current = null;
      if (dragging) {
        setDragging(false);
        wrap.current?.style.removeProperty("transform");
      }
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      const next = sideForKey(e.key);
      if (!next) return;
      e.preventDefault();
      moveTo(next);
    },
  };

  /** True once after a drag, so the click that ends it doesn't also open or close the pill. */
  function consumeDragClick() {
    const swallowed = swallowClick.current;
    swallowClick.current = false;
    return swallowed;
  }

  return { side, dragging, moveTo, handlers, consumeDragClick };
}
