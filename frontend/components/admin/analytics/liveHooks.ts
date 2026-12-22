"use client";

import { useEffect, useLayoutEffect, useRef, useState, type PointerEventHandler, type RefObject } from "react";
import { motionIsReduced } from "../../../lib/motion";
import { blendSeries, crossedUp, easeOutCubic, type GaugeLevel } from "../../../lib/admin/liveMotion";

/**
 * A series that eases to its new shape in `ms` (M239): a new point grows the line at its end, and a new range
 * morphs it. It starts from wherever the line is drawn now, so an update that lands mid-move turns smoothly.
 * Under Reduce motion, or on the first value, it just is the series.
 */
export function useTweenedSeries(target: number[], ms = 600): number[] {
  const [shown, setShown] = useState(target);
  const drawn = useRef(target);
  const first = useRef(true);
  useEffect(() => {
    if (first.current || motionIsReduced()) {
      first.current = false;
      drawn.current = target;
      setShown(target);
      return;
    }
    const from = drawn.current;
    const startedAt = performance.now();
    let frame = 0;
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / ms);
      const next = progress === 1 ? target : blendSeries(from, target, easeOutCubic(progress));
      drawn.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // `target` is a new array on every render of the parent; its contents are what matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [target.join(","), ms]);
  return shown;
}

/**
 * Holds `value` still while the pointer is over the element that spreads `handlers` (M245): a number or row under
 * the pointer never moves, and the latest value is applied the moment the pointer leaves.
 */
export function useHeldWhileHovered<T>(value: T): { shown: T; handlers: { onPointerEnter: PointerEventHandler; onPointerLeave: PointerEventHandler } } {
  const [held, setHeld] = useState<{ value: T } | null>(null);
  return {
    shown: held ? held.value : value,
    handlers: {
      onPointerEnter: (event) => event.pointerType !== "touch" && setHeld({ value }),
      onPointerLeave: () => setHeld(null),
    },
  };
}

/**
 * Which of a chart's `count` steps the pointer reads. A mouse reads while it is over the chart; a finger picks a step by a tap or a
 * sideways drag and it stays picked. `mouse: false` leaves the mouse to the chart's own tooltips.
 */
export function useStepPick(count: number, { mouse = true } = {}) {
  const [picked, setPicked] = useState<number | null>(null);
  const pick: PointerEventHandler = (event) => {
    if (count === 0 || (event.pointerType === "mouse" && !mouse)) return;
    const { left, width } = event.currentTarget.getBoundingClientRect();
    setPicked(Math.max(0, Math.min(count - 1, Math.round(((event.clientX - left) / width) * (count - 1)))));
  };
  const leave: PointerEventHandler = (event) => {
    if (event.pointerType === "mouse") setPicked(null);
  };
  return { picked, handlers: { onPointerDown: pick, onPointerMove: pick, onPointerLeave: leave } };
}

/**
 * Slides the children of `container` to their new places when `order` changes (M236, M240): older entries move
 * down as a new one arrives, and a re-ranked page glides to its rank. Children are found by `data-flip="key"`.
 */
export function useFlip(container: RefObject<HTMLElement | null>, order: string, ms = 400) {
  const tops = useRef(new Map<string, number>());
  useLayoutEffect(() => {
    const root = container.current;
    if (!root) return;
    const next = new Map<string, number>();
    const rows = [...root.querySelectorAll<HTMLElement>("[data-flip]")];
    for (const row of rows) next.set(row.dataset.flip ?? "", row.offsetTop);
    if (!motionIsReduced()) {
      for (const row of rows) {
        const before = tops.current.get(row.dataset.flip ?? "");
        const now = next.get(row.dataset.flip ?? "") ?? 0;
        if (before === undefined || before === now) continue;
        row.animate([{ transform: `translateY(${before - now}px)` }, { transform: "none" }], { duration: ms, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
      }
    }
    tops.current = next;
  }, [container, order, ms]);
}

/** How many times `level` has moved to a worse state since mount (M242); each crossing plays the row's one flash. */
export function useCrossings(level: GaugeLevel | undefined): number {
  const [state, setState] = useState<{ level: GaugeLevel | undefined; crossings: number }>({ level, crossings: 0 });
  if (state.level !== level) {
    const worse = level !== undefined && crossedUp(state.level ?? null, level);
    setState({ level, crossings: state.crossings + (worse ? 1 : 0) });
  }
  return state.crossings;
}
