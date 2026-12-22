"use client";

import { useRef, type PointerEvent, type ReactNode } from "react";
import { commits, rowOffset, swipeAxis, uncovered, type SwipeSide } from "../../lib/rowSwipe";

export interface SwipeAction {
  label: string;
  tone: "acc" | "vio" | "warn" | "bad";
  run: () => void;
}

interface SwipeRowProps {
  start?: SwipeAction;
  end?: SwipeAction;
  className?: string;
  /** From `useChangedMark`: the assistant changed this row a moment ago. */
  "data-changed"?: true;
  children: ReactNode;
}

/**
 * A list row that a finger drags sideways to act on it (board 24, M155). The action's name shows under the row as it moves; past a
 * third of the width it lights up, and letting go does it. `start` waits at the row's start, `end` at its end. The gesture is only
 * a short cut, so the caller keeps the same actions in the row's menu.
 */
export default function SwipeRow({ start, end, className, "data-changed": changed, children }: SwipeRowProps) {
  const row = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: number; x: number; y: number; moving: boolean } | null>(null);
  const actions: Record<SwipeSide, SwipeAction | undefined> = { start, end };

  const settle = () => {
    drag.current = null;
    const host = row.current;
    if (!host) return;
    host.style.removeProperty("--swipe");
    delete host.dataset.swipe;
    delete host.dataset.ready;
  };

  function onPointerDown(event: PointerEvent) {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, moving: false };
  }

  function onPointerMove(event: PointerEvent) {
    const from = drag.current;
    const host = row.current;
    if (!from || !host || event.pointerId !== from.id) return;
    const dx = event.clientX - from.x;
    if (!from.moving) {
      const axis = swipeAxis(dx, event.clientY - from.y);
      if (axis === "page") drag.current = null;
      if (axis !== "sideways") return;
      from.moving = true;
      host.setPointerCapture(event.pointerId);
    }
    const side = uncovered(dx);
    const acts = actions[side] !== undefined;
    host.dataset.swipe = side;
    host.toggleAttribute("data-ready", commits(dx, host.offsetWidth, acts));
    host.style.setProperty("--swipe", `${rowOffset(dx, acts)}px`);
  }

  function onPointerUp(event: PointerEvent) {
    const from = drag.current;
    const host = row.current;
    if (!from?.moving || !host || event.pointerId !== from.id) return settle();
    const dx = event.clientX - from.x;
    const action = actions[uncovered(dx)];
    const acts = commits(dx, host.offsetWidth, action !== undefined);
    settle();
    if (acts) action?.run();
  }

  return (
    <div ref={row} className={className ? `k-swipe ${className}` : "k-swipe"} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={settle}>
      {(["start", "end"] as const).map((side) => {
        const action = actions[side];
        return (
          action && (
            <span key={side} className={`k-swipe-act ${side}`} data-tone={action.tone} aria-hidden="true">
              {action.label}
            </span>
          )
        );
      })}
      <div className="k-swipe-body" data-changed={changed}>{children}</div>
    </div>
  );
}
