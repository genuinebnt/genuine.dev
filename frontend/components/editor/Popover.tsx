"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { createPortal, flushSync } from "react-dom";
import { onOutsidePress } from "../../lib/outsidePress";
import { moveInMenu } from "./menuKeys";

/** An element, or a function that reads a rectangle afresh (the caret, which moves when the page scrolls). */
type Anchor = HTMLElement | (() => DOMRect | null) | null;

type Position = { left: number; top: number; maxHeight: number };

const GAP = 6;
const EDGE = 12;
/** A menu squeezed lower than this is no use, so it overlaps its anchor instead. */
const MIN_HEIGHT = 120;

function rectOf(anchor: Anchor): DOMRect | null {
  return typeof anchor === "function" ? anchor() : (anchor?.getBoundingClientRect() ?? null);
}

/** The panel's own size, whatever height it was last squeezed to, without losing where its lists are scrolled. */
function naturalSize(panel: HTMLElement): { width: number; height: number } {
  const scrollers = [panel, ...panel.querySelectorAll<HTMLElement>("[data-scroll]")].map((element) => [element, element.scrollTop] as const);
  const squeezed = panel.style.maxHeight;
  panel.style.maxHeight = "";
  // Layout size, not the on-screen box, which the opening animation scales.
  const size = { width: panel.offsetWidth, height: panel.offsetHeight };
  panel.style.maxHeight = squeezed;
  for (const [element, top] of scrollers) element.scrollTop = top;
  return size;
}

/**
 * A menu or panel pinned below an anchor (a button, or the caret's rectangle), drawn in a
 * portal with fixed coordinates so no scrolling strip or pane can clip it. It opens above the
 * anchor when there's no room below, inside the visible viewport, and a scroll carries it along
 * with its anchor on the side it opened. It closes on Escape, a click outside it and its anchor, or Tab past
 * its last control.
 */
export function Popover({
  anchor,
  onClose,
  className,
  children,
  align = "start",
  keepClear,
  menu,
}: {
  anchor: Anchor;
  onClose: () => void;
  className: string;
  children: ReactNode;
  align?: "start" | "end";
  /** A region (the block being typed in) the menu must not cover: it opens past its edge instead. */
  keepClear?: DOMRect | (() => DOMRect | null) | null;
  /** Names the panel as a menu: the chosen item takes the focus as it opens and the arrow keys move among the items. */
  menu?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<Position | null>(null);
  /** Where the anchor was when the panel was last put somewhere. */
  const placedAt = useRef<DOMRect | null>(null);
  // Read on the first render, before anything inside takes the focus, so Escape can put it back.
  const [opener] = useState(() => (typeof document === "undefined" ? null : document.activeElement));

  const place = useCallback(() => {
    const rect = rectOf(anchor);
    const panel = ref.current;
    if (!rect || !panel) return;
    placedAt.current = rect;
    const { width, height } = naturalSize(panel);
    // The part of the window a phone's keyboard leaves showing.
    const view = window.visualViewport;
    const viewTop = view?.offsetTop ?? 0;
    const viewBottom = viewTop + (view?.height ?? window.innerHeight);
    const wanted = align === "end" ? rect.right - width : rect.left;
    const left = Math.max(EDGE, Math.min(wanted, window.innerWidth - width - EDGE));
    const roomBelow = (from: number) => viewBottom - EDGE - from;
    const roomAbove = (from: number) => from - viewTop - EDGE;
    const clear = typeof keepClear === "function" ? keepClear() : keepClear;
    // Preferred edge to hang from: past the active block when it leaves room, else the anchor.
    const edges = clear && clear.height > 0 ? [clear, rect] : [rect];
    let placement: { top: number; maxHeight: number } | null = null;
    for (const edge of edges) {
      const belowTop = edge.bottom + GAP;
      const aboveBottom = edge.top - GAP;
      if (roomBelow(belowTop) >= height) placement = { top: belowTop, maxHeight: height };
      else if (roomAbove(aboveBottom) >= height) placement = { top: aboveBottom - height, maxHeight: height };
      if (placement) break;
    }
    if (!placement) {
      const below = roomBelow(rect.bottom + GAP);
      const above = roomAbove(rect.top - GAP);
      placement =
        below >= above
          ? { top: rect.bottom + GAP, maxHeight: Math.max(below, MIN_HEIGHT) }
          : { top: viewTop + EDGE, maxHeight: Math.max(above, MIN_HEIGHT) };
    }
    const next = { left, ...placement };
    setPosition((current) => (current && current.left === next.left && current.top === next.top && current.maxHeight === next.maxHeight ? current : next));
  }, [anchor, align, keepClear]);

  useLayoutEffect(place, [place, children]);

  useEffect(() => {
    // Carried, not placed anew: another side may have more room now, and the menu would jump over its anchor under the reader's finger.
    const onScroll = (event: Event) => {
      const was = placedAt.current;
      const now = rectOf(anchor);
      if (!was || !now || ref.current?.contains(event.target as Node)) return;
      const [across, down] = [now.left - was.left, now.top - was.top];
      if (across === 0 && down === 0) return;
      placedAt.current = now;
      // Drawn at once: a frame later the menu would trail behind its anchor.
      flushSync(() => setPosition((current) => current && { ...current, left: current.left + across, top: current.top + down }));
    };
    const view = window.visualViewport;
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", place);
    view?.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", place);
      view?.removeEventListener("resize", place);
    };
  }, [anchor, place]);

  useEffect(() => {
    if (!menu) return;
    const panel = ref.current;
    const chosen = panel?.querySelector<HTMLElement>('[aria-checked="true"]') ?? panel?.querySelector<HTMLElement>('[role^="menuitem"]:not(:disabled), button:not(:disabled)');
    chosen?.focus({ preventScroll: true });
    chosen?.scrollIntoView({ block: "nearest" });
  }, [menu]);

  // A panel that is not a menu takes the focus only when a key opened it: a mouse leaves the cursor where it was.
  useEffect(() => {
    const panel = ref.current;
    if (menu || !(anchor instanceof HTMLElement) || !panel || panel.contains(document.activeElement) || !anchor.matches(":focus-visible")) return;
    panel.querySelector<HTMLElement>("button:not(:disabled), a[href]")?.focus();
  }, [anchor, menu]);

  // A choice that closes the panel from inside takes the focused item with it: the button gets the focus back.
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
    if (!(anchor instanceof HTMLElement) || !anchor.hasAttribute("aria-haspopup")) return;
    anchor.setAttribute("aria-expanded", "true");
    return () => anchor.setAttribute("aria-expanded", "false");
  }, [anchor]);

  /** Closes, and hands the focus back when it was in here, so a keyboard is not left on nothing. */
  const dismiss = useCallback(() => {
    const inside = ref.current?.contains(document.activeElement);
    onClose();
    if (inside && opener instanceof HTMLElement) opener.focus();
  }, [onClose, opener]);

  // The panel sits at the end of the page, so tabbing past its edge would land somewhere unrelated; it closes instead.
  const onKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (menu) moveInMenu(event);
    if (event.key !== "Tab") return;
    const stops = [...event.currentTarget.querySelectorAll<HTMLElement>('input, textarea, button:not(:disabled):not([tabindex="-1"]), a[href]')];
    if (!menu && document.activeElement !== stops.at(event.shiftKey ? 0 : -1)) return;
    event.preventDefault();
    dismiss();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss();
    };
    const inside = (target: Element) => Boolean(ref.current?.contains(target)) || (anchor instanceof HTMLElement && anchor.contains(target));
    const stop = onOutsidePress(inside, onClose);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stop();
    };
  }, [anchor, onClose, dismiss]);

  return createPortal(
    <div
      ref={ref}
      className={`ed-pop ${className}`}
      role={menu ? "menu" : undefined}
      aria-label={menu}
      // Off screen rather than hidden while unmeasured: a hidden field would refuse the focus it asks for on mount.
      style={position ? { left: position.left, top: position.top, maxHeight: position.maxHeight } : { left: -9999, top: 0 }}
      onKeyDown={onKeyDown}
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
