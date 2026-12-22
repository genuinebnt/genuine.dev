"use client";

import { useEffect, useRef, type MouseEvent, type PointerEvent } from "react";

/** A press this long is held on purpose; Android and iOS open their own menus at about the same time. */
export const HOLD_MS = 450;
/** A finger that moves further than this is scrolling or dragging. */
export const SLIP_PX = 8;

/** Handlers that call `onHold` when a finger rests on the element. The tap that would follow is swallowed; a mouse is left alone. */
export function useLongPress(onHold: (element: HTMLElement) => void) {
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const held = useRef(false);

  const cancel = () => {
    window.clearTimeout(press.current?.timer);
    press.current = null;
  };
  useEffect(() => cancel, []);

  return {
    onPointerDown(event: PointerEvent<HTMLElement>) {
      held.current = false;
      if (event.pointerType === "mouse" || !event.isPrimary) return;
      const element = event.currentTarget;
      const timer = window.setTimeout(() => {
        press.current = null;
        held.current = true;
        onHold(element);
      }, HOLD_MS);
      press.current = { timer, x: event.clientX, y: event.clientY };
    },
    onPointerMove(event: PointerEvent<HTMLElement>) {
      const from = press.current;
      if (from && Math.hypot(event.clientX - from.x, event.clientY - from.y) > SLIP_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    // What is around the element took the finger over, to drag.
    onLostPointerCapture: cancel,
    onContextMenu(event: MouseEvent<HTMLElement>) {
      // Only the menu a finger's hold brings up; a right click still opens the browser's.
      if (held.current || press.current) event.preventDefault();
    },
    onClickCapture(event: MouseEvent<HTMLElement>) {
      if (!held.current) return;
      held.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
}
