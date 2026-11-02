"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type Anchor = DOMRect | HTMLElement | null;

const GAP = 6;
const EDGE = 12;

function rectOf(anchor: Anchor): DOMRect | null {
  if (!anchor) return null;
  return anchor instanceof HTMLElement ? anchor.getBoundingClientRect() : anchor;
}

/**
 * A menu or panel pinned below an anchor (a button, or the caret's rectangle), drawn in a
 * portal with fixed coordinates so no scrolling strip or pane can clip it. It flips above the
 * anchor when there's no room below, keeps inside the viewport, and closes on Escape or a
 * click outside it and its anchor.
 */
export function Popover({
  anchor,
  onClose,
  className,
  children,
  align = "start",
  keepClear,
}: {
  anchor: Anchor;
  onClose: () => void;
  className: string;
  children: ReactNode;
  align?: "start" | "end";
  /** A region (the block being typed in) the menu must not cover: it opens past its edge instead. */
  keepClear?: DOMRect | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number; maxHeight: number } | null>(null);

  useLayoutEffect(() => {
    const rect = rectOf(anchor);
    const panel = ref.current;
    if (!rect || !panel) return;
    const { width, height } = panel.getBoundingClientRect();
    let left = align === "end" ? rect.right - width : rect.left;
    left = Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE));
    const roomBelow = (from: number) => window.innerHeight - EDGE - from;
    const roomAbove = (from: number) => from - EDGE;
    const fits = (room: number) => room >= height;
    const clear = keepClear && keepClear.height > 0 ? keepClear : null;
    // Preferred edge to hang from: past the active block when it leaves room, else the caret.
    const edges = clear ? [clear, rect] : [rect];
    let placement: { top: number; maxHeight: number } | null = null;
    for (const edge of edges) {
      const belowTop = edge.bottom + GAP;
      const aboveBottom = edge.top - GAP;
      if (fits(roomBelow(belowTop))) placement = { top: belowTop, maxHeight: height };
      else if (fits(roomAbove(aboveBottom))) placement = { top: aboveBottom - height, maxHeight: height };
      if (placement) break;
    }
    if (!placement) {
      const edge = rect;
      const below = roomBelow(edge.bottom + GAP);
      const above = roomAbove(edge.top - GAP);
      placement =
        below >= above
          ? { top: edge.bottom + GAP, maxHeight: Math.max(below, 120) }
          : { top: EDGE, maxHeight: Math.max(above, 120) };
    }
    setPosition({ left, ...placement });
  }, [anchor, align, children, keepClear]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target)) return;
      if (anchor instanceof HTMLElement && anchor.contains(target)) return;
      onClose();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={ref}
      className={`ed-pop ${className}`}
      style={position ? { left: position.left, top: position.top, maxHeight: position.maxHeight } : { left: -9999, top: 0, visibility: "hidden" }}
      // Keep the editor's selection while clicking inside a menu opened from it.
      onMouseDown={(event) => {
        if (!(event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement)) event.preventDefault();
      }}
    >
      {children}
    </div>,
    document.body,
  );
}
