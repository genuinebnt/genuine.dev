"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { moveMenuFocus } from "../ui/menuKeyboard";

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
 *
 * A button's menu opened from the keyboard takes the focus. Arrows, Home, End and first letters move in it, Escape
 * gives the focus back to the button, and Tab past either end leaves from the button.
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

  const place = useCallback(() => {
    const rect = rectOf(anchor);
    const panel = ref.current;
    if (!rect || !panel) return;
    // Measured without the height set last time, or a list that was narrowed could never grow back.
    const { scrollTop } = panel;
    const capped = panel.style.maxHeight;
    panel.style.maxHeight = "";
    // Layout sizes, which the entrance animation's scale does not shrink.
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    panel.style.maxHeight = capped;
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
    panel.style.maxHeight = `${placement.maxHeight}px`;
    panel.scrollTop = scrollTop;
    setPosition({ left, ...placement });
  }, [anchor, align, keepClear]);

  useLayoutEffect(() => {
    place();
  }, [place, children]);

  // A button's menu follows the button when the page or the window moves under it.
  useEffect(() => {
    if (!(anchor instanceof HTMLElement)) return;
    const follow = (event: Event) => {
      if (!ref.current?.contains(event.target as Node)) place();
    };
    window.addEventListener("resize", follow);
    window.addEventListener("scroll", follow, true);
    return () => {
      window.removeEventListener("resize", follow);
      window.removeEventListener("scroll", follow, true);
    };
  }, [anchor, place]);

  useEffect(() => {
    const panel = ref.current;
    // Only the keyboard moves the focus in: a mouse leaves the cursor in the text.
    if (!(anchor instanceof HTMLElement) || !panel || panel.contains(document.activeElement) || !anchor.matches(":focus-visible")) return;
    (panel.querySelector<HTMLElement>("button.on, [aria-checked=true]") ?? panel.querySelector<HTMLElement>("button:not(:disabled), a[href]"))?.focus();
  }, [anchor]);

  // A choice that closes the menu from inside takes the focused item with it: the button gets the focus back.
  useLayoutEffect(() => {
    const panel = ref.current;
    const button = anchor instanceof HTMLElement ? anchor : null;
    return () => {
      if (!button || !panel?.contains(document.activeElement)) return;
      queueMicrotask(() => {
        if (!panel.isConnected && document.activeElement === document.body) button.focus();
      });
    };
  }, [anchor]);

  useEffect(() => {
    const button = anchor instanceof HTMLElement ? anchor : null;
    const onKey = (event: KeyboardEvent) => {
      const panel = ref.current;
      if (!panel) return;
      const inside = panel.contains(document.activeElement);
      if (event.key === "Escape") {
        if (inside) button?.focus();
        onClose();
        return;
      }
      if (!button || (!inside && document.activeElement !== button)) return;
      if (event.key === "Tab" && inside) {
        const stops = [...panel.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input, textarea")];
        if (document.activeElement !== stops[event.shiftKey ? 0 : stops.length - 1]) return;
        // The panel sits at the end of the document, so Tab carries on from the button it belongs to.
        button.focus();
        onClose();
        return;
      }
      moveMenuFocus(event, panel, "button, a[href]");
    };
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (ref.current?.contains(target)) return;
      if (button?.contains(target)) return;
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
      // Unplaced, it is see-through and not hidden: a field inside takes `autoFocus` as it mounts, which a hidden one cannot.
      style={position ? { left: position.left, top: position.top, maxHeight: position.maxHeight } : { left: 0, top: 0, opacity: 0, pointerEvents: "none" }}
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
