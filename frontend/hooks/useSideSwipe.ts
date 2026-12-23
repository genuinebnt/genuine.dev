"use client";

import { useEffect, useEffectEvent } from "react";
import { releaseVelocity, withSample, type DragSample } from "../lib/flick";
import { swipeAxis } from "../lib/rowSwipe";

/** The browser's own back and forward swipes start here; a drag from the very edge is theirs. */
const EDGE_PX = 18;
/** What a finger moves by itself. A drag that starts on one is never the page's. */
const OWN_DRAG = "input, textarea, select, [contenteditable=true], [role=slider], [data-own-drag]";

/** Whether something between `target` and `host` scrolls sideways and has more to show than fits. */
function scrollsSideways(target: Element, host: Element): boolean {
  for (let element: Element | null = target; element && element !== host; element = element.parentElement) {
    if (element.scrollWidth <= element.clientWidth + 1) continue;
    const { overflowX } = getComputedStyle(element);
    if (overflowX === "auto" || overflowX === "scroll") return true;
  }
  return false;
}

/**
 * Follows a finger that drags `host` sideways, for pages that lie beside each other. The page still scrolls up and down by itself
 * (`touch-action: pan-y`, set here), and what scrolls or drags sideways inside it keeps its own gesture. `move` gets how far the
 * finger went; `end` gets that and its speed in px per ms, or no speed when the browser took the touch away.
 */
export function useSideSwipe(
  host: () => HTMLElement | null,
  active: boolean,
  handlers: { start: () => void; move: (dx: number) => void; end: (dx: number, velocity: number) => void },
) {
  const start = useEffectEvent(handlers.start);
  const move = useEffectEvent(handlers.move);
  const end = useEffectEvent(handlers.end);
  const find = useEffectEvent(host);

  useEffect(() => {
    const element = active ? find() : null;
    if (!element) return;
    let press: { id: number; x: number; y: number; from: number | null; samples: DragSample[] } | null = null;

    const onDown = (event: PointerEvent) => {
      if (event.pointerType === "mouse") return;
      // A second finger is a pinch.
      if (!event.isPrimary) return finish(event, 0);
      const target = event.target as Element;
      const atEdge = event.clientX < EDGE_PX || event.clientX > window.innerWidth - EDGE_PX;
      if (atEdge || target.closest(OWN_DRAG) || scrollsSideways(target, element) || !(getSelection()?.isCollapsed ?? true)) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, from: null, samples: [] };
    };
    const onMove = (event: PointerEvent) => {
      if (press?.id !== event.pointerId) return;
      if (press.from === null) {
        const axis = swipeAxis(event.clientX - press.x, event.clientY - press.y);
        if (axis === "page") press = null;
        if (axis !== "sideways" || !press) return;
        // From here on, so the page does not jump by what it took to tell the direction.
        press.from = event.clientX;
        element.setPointerCapture(event.pointerId);
        start();
      }
      press.samples = withSample(press.samples, { px: event.clientX, at: event.timeStamp });
      move(event.clientX - press.from);
    };
    const finish = (event: PointerEvent, velocity: number) => {
      if (!press) return;
      const { from, id } = press;
      press = null;
      if (from === null || (event.isPrimary && id !== event.pointerId)) return;
      swallowClick(element);
      end(event.clientX - from, velocity);
    };
    const onUp = (event: PointerEvent) => finish(event, press ? releaseVelocity(press.samples, event.timeStamp) : 0);
    const onCancel = (event: PointerEvent) => finish(event, 0);

    const touchAction = element.style.touchAction;
    element.style.touchAction = "pan-y pinch-zoom";
    element.addEventListener("pointerdown", onDown);
    element.addEventListener("pointermove", onMove);
    element.addEventListener("pointerup", onUp);
    element.addEventListener("pointercancel", onCancel);
    return () => {
      element.style.touchAction = touchAction;
      element.removeEventListener("pointerdown", onDown);
      element.removeEventListener("pointermove", onMove);
      element.removeEventListener("pointerup", onUp);
      element.removeEventListener("pointercancel", onCancel);
    };
  }, [active]);
}

/** A drag that ends on a link is not a press of it. The click, when there is one, comes in the same task. */
function swallowClick(element: HTMLElement) {
  const stop = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
  };
  element.addEventListener("click", stop, { capture: true, once: true });
  setTimeout(() => element.removeEventListener("click", stop, { capture: true }));
}
