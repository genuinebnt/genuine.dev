"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type RefObject } from "react";
import {
  arrange,
  clampPoint,
  dragStarted,
  nudgeForKey,
  placeFromPoint,
  pointFromPlace,
  readPlace,
  writePlace,
  type Place,
  type Point,
  type Size,
  type Viewport,
} from "../../lib/floating/placement";
import { motionIsReduced } from "../../lib/motion";

/** How long the pill takes to glide back to its default corner. A duration, so it feels the same at any refresh rate. */
const SETTLE_MS = 320;
/** The click that ends a drag arrives within a few milliseconds of the release. */
const DRAG_CLICK_WINDOW_MS = 80;

function viewport(): Viewport {
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"));
  return { width: window.innerWidth, height: window.innerHeight, top: Number.isFinite(header) ? header : 0 };
}

function sizeOf(el: HTMLElement): Size {
  return { width: el.offsetWidth, height: el.offsetHeight };
}

function put(el: HTMLElement, point: Point) {
  el.style.left = `${point.x}px`;
  el.style.top = `${point.y}px`;
  el.style.right = "auto";
  el.style.bottom = "auto";
}

/** Whether the pill has been moved from its corner, and the way back. */
export type PillPosition = { moved: boolean; reset: () => void };

/**
 * Lets the reading pill be put anywhere in the viewport: drag its button (mouse, pen or finger), press the arrow
 * keys while it has focus (Shift for a bigger step, Home to put it back), or call `reset`. The position is kept
 * per browser as a share of the free range, so it survives a resize. Whenever the pill or its panel changes, the
 * panel is arranged again so it opens on the side that fits (`--pnl-*` on the wrapper, read by `_post.scss`).
 *
 * `openKey` must change whenever a panel opens, closes or changes, so it is measured again.
 */
export function usePlacement(wrap: RefObject<HTMLElement | null>, openKey: string) {
  const [place, setPlace] = useState<Place | null>(null);
  const [dragging, setDragging] = useState(false);
  const [resized, setResized] = useState(0);
  const press = useRef<{ pointer: Point; pill: Point } | null>(null);
  const isDragging = useRef(false);
  const lastPoint = useRef<Point | null>(null);
  const dragEndedAt = useRef(-Infinity);
  // Where the pill was on screen when it was reset, so the glide starts from there.
  const glideFrom = useRef<DOMRect | null>(null);

  useEffect(() => setPlace(readPlace()), []);

  useEffect(() => {
    const onResize = () => setResized((n) => n + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    if (place) put(el, pointFromPlace(place, sizeOf(el), viewport()));
    else for (const side of ["left", "top", "right", "bottom"] as const) el.style.removeProperty(side);
    arrangePanel(el);

    const from = glideFrom.current;
    glideFrom.current = null;
    if (!from || motionIsReduced()) return;
    const to = el.getBoundingClientRect();
    const dx = from.left - to.left;
    const dy = from.top - to.top;
    if (dx === 0 && dy === 0) return;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: SETTLE_MS, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
  }, [place, resized, openKey, wrap]);

  function commit(point: Point) {
    const el = wrap.current;
    if (!el) return;
    const next = placeFromPoint(point, sizeOf(el), viewport());
    setPlace(next);
    writePlace(next);
  }

  function reset() {
    const el = wrap.current;
    if (el) glideFrom.current = el.getBoundingClientRect();
    setPlace(null);
    writePlace(null);
  }

  const handlers = {
    onPointerDown(e: PointerEvent<HTMLElement>) {
      const el = wrap.current;
      if (e.button !== 0 || !el) return;
      const box = el.getBoundingClientRect();
      press.current = { pointer: { x: e.clientX, y: e.clientY }, pill: { x: box.left, y: box.top } };
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove(e: PointerEvent<HTMLElement>) {
      const start = press.current;
      const el = wrap.current;
      if (!start || !el) return;
      const dx = e.clientX - start.pointer.x;
      const dy = e.clientY - start.pointer.y;
      if (!isDragging.current) {
        if (!dragStarted(dx, dy)) return;
        isDragging.current = true;
        setDragging(true);
      }
      const point = clampPoint({ x: start.pill.x + dx, y: start.pill.y + dy }, sizeOf(el), viewport());
      lastPoint.current = point;
      put(el, point);
    },
    onPointerUp() {
      press.current = null;
      if (!isDragging.current) return;
      isDragging.current = false;
      setDragging(false);
      dragEndedAt.current = performance.now();
      if (lastPoint.current) commit(lastPoint.current);
    },
    onPointerCancel() {
      press.current = null;
      if (!isDragging.current) return;
      isDragging.current = false;
      setDragging(false);
      // Back to where it was before the gesture.
      setResized((n) => n + 1);
    },
    onKeyDown(e: KeyboardEvent<HTMLElement>) {
      const el = wrap.current;
      if (!el) return;
      if (e.key === "Home") {
        e.preventDefault();
        reset();
        return;
      }
      const step = nudgeForKey(e.key, e.shiftKey);
      if (!step) return;
      e.preventDefault();
      const box = el.getBoundingClientRect();
      commit(clampPoint({ x: box.left + step.x, y: box.top + step.y }, sizeOf(el), viewport()));
    },
  };

  /** True for the click that ends a drag, so releasing the pill doesn't also open or close it. */
  function consumeDragClick() {
    return performance.now() - dragEndedAt.current < DRAG_CLICK_WINDOW_MS;
  }

  const position: PillPosition = { moved: place !== null, reset };
  return { position, dragging, handlers, consumeDragClick };
}

/** Writes where the open panel goes, as custom properties on the wrapper. */
function arrangePanel(wrap: HTMLElement) {
  const panel = wrap.querySelector<HTMLElement>(":scope > .rdl-panel");
  if (!panel) return;
  const box = wrap.getBoundingClientRect();
  // `scrollHeight` is the panel's full height whatever cap it is under, so the choice doesn't depend on its last cap.
  const size: Size = { width: panel.offsetWidth, height: panel.scrollHeight + (panel.offsetHeight - panel.clientHeight) };
  const { left, vertical, offset, maxHeight } = arrange({ x: box.left, y: box.top, width: box.width, height: box.height }, size, viewport());
  const set = (name: string, value: string) => wrap.style.setProperty(name, value);
  set("--pnl-l", `${left}px`);
  set("--pnl-t", vertical === "below" ? `${box.height + offset}px` : "auto");
  set("--pnl-b", vertical === "above" ? `${box.height + offset}px` : "auto");
  set("--pnl-max", `${maxHeight}px`);
  set("--pnl-o", `${box.width / 2 - left}px ${vertical === "above" ? "100%" : "0"}`);
}
