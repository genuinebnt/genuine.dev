"use client";

import { useCallback, useEffect, useRef } from "react";
import { flushSync } from "react-dom";
import { aside, edgeScroll, landing, type Span } from "../lib/sortable";

/** How far a mouse moves before a press on a row is a drag, so a click stays a click. */
const LIFT_PX = 4;

/**
 * Reordering a list by dragging its rows, one behaviour for finger, pen and mouse. The list takes the returned ref; in it a row
 * carries `data-sortable` and its handle `data-grip`. A finger drags by the handle, since the rest of the row scrolls the page; a
 * mouse by any part that is not a control. The row follows the pointer, the others move aside, and `onMove` is called once, when it
 * has landed. Escape puts it back. `first` is the first place a row may take. The arrow keys are `moveByKey`, or the caller's own where they mean something else.
 */
export function useSortable(onMove: (from: number, to: number) => void, first = 0) {
  const land = useRef(onMove);
  useEffect(() => {
    land.current = onMove;
  });

  return useCallback((host: HTMLElement | null) => {
    if (!host) return;
    let drag: { id: number; startY: number; y: number; startScroll: number; from: number; to: number; rows: HTMLElement[]; spans: Span[]; lifted: boolean; frame: number } | null = null;

    const place = () => {
      if (!drag) return;
      const by = drag.y - drag.startY + window.scrollY - drag.startScroll;
      drag.to = landing(drag.spans, drag.from, by, first);
      drag.rows.forEach((row, index) => {
        row.style.transform = `translateY(${index === drag!.from ? by : aside(drag!.spans, index, drag!.from, drag!.to)}px)`;
      });
    };

    const lift = () => {
      if (!drag) return;
      drag.lifted = true;
      host.dataset.sorting = "";
      drag.rows[drag.from].dataset.lifted = "up";
      const follow = () => {
        if (!drag) return;
        const by = edgeScroll(drag.y, window.innerHeight);
        if (by !== 0) {
          window.scrollBy({ top: by, behavior: "instant" });
          place();
        }
        drag.frame = requestAnimationFrame(follow);
      };
      drag.frame = requestAnimationFrame(follow);
    };

    const drop = async (keep: boolean) => {
      const done = drag;
      drag = null;
      if (!done) return;
      cancelAnimationFrame(done.frame);
      if (!done.lifted) return;
      const { rows, spans, from } = done;
      const to = keep ? done.to : from;
      rows[from].dataset.lifted = "landing";
      rows.forEach((row, index) => (row.style.transform = `translateY(${aside(spans, index, from, to)}px)`));
      await Promise.allSettled(rows.flatMap((row) => row.getAnimations().map((animation) => animation.finished)));
      // The new order and the end of the transforms are one paint: the rows are already where they will be.
      delete host.dataset.sorting;
      delete rows[from].dataset.lifted;
      rows.forEach((row) => (row.style.transform = ""));
      if (to !== from) flushSync(() => land.current(from, to));
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || drag || host.dataset.sorting !== undefined) return;
      const target = event.target as HTMLElement;
      const row = target.closest<HTMLElement>("[data-sortable]");
      const grip = target.closest("[data-grip]");
      if (!row || (!grip && (event.pointerType !== "mouse" || target.closest("a, button, input, select, textarea, label, [role='switch']")))) return;
      const rows = [...host.querySelectorAll<HTMLElement>("[data-sortable]")];
      const from = rows.indexOf(row);
      if (from < first) return;
      const spans = rows.map((each) => {
        const { top, bottom } = each.getBoundingClientRect();
        return { top, bottom };
      });
      drag = { id: event.pointerId, startY: event.clientY, y: event.clientY, startScroll: window.scrollY, from, to: from, rows, spans, lifted: false, frame: 0 };
      host.setPointerCapture(event.pointerId);
    };
    const onPointerMove = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return;
      drag.y = event.clientY;
      if (!drag.lifted && Math.abs(drag.y - drag.startY) < LIFT_PX) return;
      if (!drag.lifted) lift();
      place();
    };
    const onUp = (event: PointerEvent) => {
      if (event.pointerId === drag?.id) void drop(event.type === "pointerup");
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || !drag?.lifted) return;
      event.preventDefault();
      event.stopPropagation();
      void drop(false);
    };

    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onPointerMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onUp);
    window.addEventListener("keydown", onKey, true);
    return () => {
      if (drag) cancelAnimationFrame(drag.frame);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onPointerMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onUp);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [first]);
}
