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
}: {
  anchor: Anchor;
  onClose: () => void;
  className: string;
  children: ReactNode;
  align?: "start" | "end";
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<{ left: number; top: number } | null>(null);

  useLayoutEffect(() => {
    const rect = rectOf(anchor);
    const panel = ref.current;
    if (!rect || !panel) return;
    const { width, height } = panel.getBoundingClientRect();
    let left = align === "end" ? rect.right - width : rect.left;
    left = Math.max(EDGE, Math.min(left, window.innerWidth - width - EDGE));
    const below = rect.bottom + GAP;
    const top = below + height > window.innerHeight - EDGE && rect.top - GAP - height > EDGE ? rect.top - GAP - height : below;
    setPosition({ left, top });
  }, [anchor, align, children]);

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
      style={position ? { left: position.left, top: position.top } : { left: -9999, top: 0, visibility: "hidden" }}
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
