"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { sideOf, type MovableView, type PanelSideName } from "../../lib/editor/layout";
import type { EditorSession } from "./useEditorSession";
import { runAction } from "../../lib/actions/registry";

/** How far the pointer travels before a press on a tab is a drag rather than a click. */
const DRAG_THRESHOLD_PX = 8;

const NAMES: Record<MovableView, string> = { outline: "Outline", checks: "Checks", ai: "✦ AI" };
const GLYPHS: Record<MovableView, string> = { outline: "☰", checks: "✓", ai: "✦" };

type Dragging = { view: MovableView; x: number; y: number; over: boolean };
type Source = { "data-view-src": MovableView; onPointerDown: (event: PointerEvent<HTMLElement>) => void; onKeyDown: (event: KeyboardEvent<HTMLElement>) => void };

const ViewDragContext = createContext<((view: MovableView) => Source) | null>(null);

/**
 * Moving a view to the other side of the editor (Refresh30, M315): drag its tab (or activity
 * icon) toward the opposite panel, where a "drop here" zone shows, or press ⌥⇧← / ⌥⇧→ on it.
 * Wraps the workspace grid's children so the zone sits in the grid, beside the canvas.
 */
export function ViewDragProvider({ session, children }: { session: EditorSession; children: ReactNode }) {
  const { layout, notify } = session;
  const { moved } = layout;
  const [dragging, setDragging] = useState<Dragging | null>(null);
  const zone = useRef<HTMLDivElement>(null);

  const move = useCallback(
    (view: MovableView, to: PanelSideName) => {
      if (sideOf({ moved }, view) === to) return;
      runAction("editor.moveView", { view, to });
      notify({ icon: "sideBySide", tone: "var(--acc)", text: `${NAMES[view].replace("✦ ", "")} moved to the ${to} panel`, detail: "drag it back, or ⌥⇧ and an arrow" });
    },
    [moved, notify],
  );

  const source = useCallback(
    (view: MovableView): Source => ({
      "data-view-src": view,
      onPointerDown: (event) => {
        if (event.button !== 0 || !event.isPrimary) return;
        const startX = event.clientX;
        const startY = event.clientY;
        let started = false;
        // Where the pointer is relative to the zone decides the drop: past its inner edge, on the target side, is a hit.
        const hit = (x: number) => {
          const box = zone.current?.getBoundingClientRect();
          if (!box) return false;
          return sideOf({ moved }, view) === "left" ? x >= box.left : x <= box.right;
        };
        const onMove = (moveEvent: globalThis.PointerEvent) => {
          if (!started && Math.hypot(moveEvent.clientX - startX, moveEvent.clientY - startY) < DRAG_THRESHOLD_PX) return;
          started = true;
          setDragging({ view, x: moveEvent.clientX, y: moveEvent.clientY, over: hit(moveEvent.clientX) });
        };
        const finish = (upEvent: globalThis.PointerEvent | null) => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          window.removeEventListener("pointercancel", onCancel);
          window.removeEventListener("keydown", onKey, true);
          setDragging(null);
          if (!started) return;
          // The press that ended a drag must not also click the tab.
          const swallow = (clickEvent: Event) => clickEvent.stopPropagation();
          window.addEventListener("click", swallow, { capture: true, once: true });
          window.setTimeout(() => window.removeEventListener("click", swallow, true), 0);
          if (upEvent && hit(upEvent.clientX)) move(view, sideOf({ moved }, view) === "left" ? "right" : "left");
        };
        const onUp = (upEvent: globalThis.PointerEvent) => finish(upEvent);
        const onCancel = () => finish(null);
        const onKey = (keyEvent: globalThis.KeyboardEvent) => {
          if (keyEvent.key !== "Escape") return;
          keyEvent.stopPropagation();
          finish(null);
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
        window.addEventListener("pointercancel", onCancel);
        window.addEventListener("keydown", onKey, true);
      },
      onKeyDown: (event) => {
        if (!event.altKey || !event.shiftKey || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) return;
        event.preventDefault();
        move(view, event.key === "ArrowLeft" ? "left" : "right");
      },
    }),
    [moved, move],
  );

  useEffect(() => {
    if (!dragging) return;
    const previous = document.body.style.cursor;
    document.body.style.cursor = "grabbing";
    return () => {
      document.body.style.cursor = previous;
    };
  }, [dragging]);

  const target: PanelSideName | null = dragging ? (sideOf(layout, dragging.view) === "left" ? "right" : "left") : null;
  const value = useMemo(() => source, [source]);
  return (
    <ViewDragContext.Provider value={value}>
      {children}
      {dragging && target && (
        <>
          <div ref={zone} className={`ed-vdrop ${target}${dragging.over ? " hot" : ""}`} aria-hidden="true">
            <span>drop here</span>
          </div>
          <div className="ed-vghost" aria-hidden="true" style={{ transform: `translate3d(${dragging.x + 12}px, ${dragging.y + 12}px, 0) rotate(-3deg)` }}>
            {GLYPHS[dragging.view]} {NAMES[dragging.view].replace("✦ ", "")}
          </div>
        </>
      )}
    </ViewDragContext.Provider>
  );
}

/** Gives, per view, the props that make its tab or activity icon a handle for moving it; nothing for the views that stay put. */
export function useViewSources(): (view: string) => Partial<Source> {
  const source = useContext(ViewDragContext);
  return (view) => (source && (view === "outline" || view === "checks" || view === "ai") ? source(view) : {});
}
