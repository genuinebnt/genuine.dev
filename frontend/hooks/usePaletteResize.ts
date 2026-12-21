"use client";

import { useCallback, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { readStoredSize, resizeBy, storeSize, type Edge, type PaletteSize } from "../lib/search/paletteSize";

const KEY_STEP = 16;

const viewport = (): PaletteSize => ({ w: window.innerWidth, h: window.innerHeight });
const storage = () => (typeof window === "undefined" ? null : window.localStorage);

/**
 * ⌘K's size. Dragging a handle writes the new size straight to the palette's style (so the drag never re-renders
 * the result list) and shows it in a chip; letting go keeps it, and it is remembered between visits.
 * Alt+arrows resize from the keyboard, Alt+0 and a double-click on a handle go back to the default.
 */
export function usePaletteResize() {
  const palette = useRef<HTMLDivElement>(null);
  const chip = useRef<HTMLSpanElement>(null);
  const [size, setSize] = useState<PaletteSize | null>(() => readStoredSize(storage()));

  const measured = useCallback((): PaletteSize => {
    const box = palette.current?.getBoundingClientRect();
    return size ?? { w: box?.width ?? 0, h: box?.height ?? 0 };
  }, [size]);

  const commit = useCallback((next: PaletteSize | null) => {
    setSize(next);
    storeSize(storage(), next);
  }, []);

  /** A handle's pointer-down; the handle names its edge in `data-edge`. */
  const startDrag = useCallback(
    (event: PointerEvent<HTMLElement>) => {
      const edge = event.currentTarget.dataset.edge as Edge | undefined;
      const box = palette.current?.getBoundingClientRect();
      if (!box || !edge || event.button !== 0) return;
      event.preventDefault();
      const handle = event.currentTarget;
      handle.setPointerCapture(event.pointerId);
      const start = { w: box.width, h: box.height };
      const [x0, y0] = [event.clientX, event.clientY];
      let latest = start;
      const show = (next: PaletteSize) => {
        palette.current?.style.setProperty("--sp-w", `${next.w}px`);
        palette.current?.style.setProperty("--sp-h", `${next.h}px`);
        if (chip.current) {
          chip.current.textContent = `${next.w} × ${next.h}`;
          chip.current.dataset.on = "true";
        }
      };
      const move = (e: globalThis.PointerEvent) => {
        latest = resizeBy(start, edge, e.clientX - x0, e.clientY - y0, viewport());
        show(latest);
      };
      const finish = () => {
        handle.removeEventListener("pointermove", move);
        handle.removeEventListener("pointerup", finish);
        handle.removeEventListener("pointercancel", finish);
        if (chip.current) delete chip.current.dataset.on;
        commit(latest);
      };
      handle.addEventListener("pointermove", move);
      handle.addEventListener("pointerup", finish);
      handle.addEventListener("pointercancel", finish);
    },
    [commit],
  );

  const reset = useCallback(() => commit(null), [commit]);

  /** Handles a resize shortcut; true when the key was one. */
  const onKey = useCallback(
    (event: { key: string; altKey: boolean }): boolean => {
      if (!event.altKey) return false;
      const start = measured();
      if (event.key === "0") reset();
      else if (event.key === "ArrowRight") commit(resizeBy(start, "e", KEY_STEP, 0, viewport()));
      else if (event.key === "ArrowLeft") commit(resizeBy(start, "e", -KEY_STEP, 0, viewport()));
      else if (event.key === "ArrowDown") commit(resizeBy(start, "s", 0, KEY_STEP, viewport()));
      else if (event.key === "ArrowUp") commit(resizeBy(start, "s", 0, -KEY_STEP, viewport()));
      else return false;
      return true;
    },
    [commit, measured, reset],
  );

  // CSS keeps a remembered size inside a smaller window, so a size saved on a big screen never overflows a small one.
  const style = size ? ({ "--sp-w": `${size.w}px`, "--sp-h": `${size.h}px` } as CSSProperties) : undefined;

  return { palette, chip, style, startDrag, reset, onKey };
}
