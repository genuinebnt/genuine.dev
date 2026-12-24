"use client";

import { leaveMotion } from "@/lib/leaveMotion";
import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from "react";
import { useViewport } from "../../hooks/useViewport";
import { clampFloat, defaultFloat, EDGES, expandedBox, LAYOUTS, resizeBox, snapsToDock, type Edge, type FloatBox, type FloatLayout } from "../../lib/floating/box";
import { usePlaced, type Placed, type Placements } from "../../lib/floating/placements";
import { FestivalLayer } from "../FestivalLayer";
import { useDismiss } from "../../hooks/useDismiss";
import CloseIcon from "./CloseIcon";
import LineIcon from "./LineIcon";
import { useMenuFocus } from "./menuFocus";

/** The header's height; a floating pane stays below it. */
function navHeight(): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
}

/** How far the arrow keys move a pane, and how far with Shift. */
const NUDGE_PX = 16;
const NUDGE_BIG_PX = 64;
/** `will-change` stays on this long after a drag, so the last frame is still composited (docs/AGENT-PLAN.md §52). */
const SETTLE_MS = 150;
const DOUBLE_TAP_MS = 320;
const GESTURE_GUARD_MS = 600;

const ARROWS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

/** A small picture of where a layout puts the pane in the window, so the choice can be made by looking. */
function Thumb({ layout }: { layout: FloatLayout }) {
  const reference = { width: 1440, height: 900 };
  const box = layout.place(reference, 56);
  return (
    <span className="fl-thumb" aria-hidden="true">
      <i style={{ left: `${(box.x / reference.width) * 100}%`, top: `${(box.y / reference.height) * 100}%`, width: `${(box.w / reference.width) * 100}%`, height: `${(box.h / reference.height) * 100}%` }} />
    </span>
  );
}

export type FloatingFrameProps = {
  placements: Placements;
  /** The kind of page the pane is on: each keeps its own place. */
  scope: string;
  label: string;
  className?: string;
  tile?: string;
  /** Lets the owner of the pane find its element, to focus the message box or tell where the focus is. */
  frameRef?: RefObject<HTMLElement | null>;
  title: ReactNode;
  /** Buttons that come before the layout, expand and close buttons. */
  actions?: ReactNode;
  /** Extra rows in the layout menu, such as docking beside the page. */
  menuExtras?: (close: () => void) => ReactNode;
  onLayout?: (layout: FloatLayout) => void;
  onClose: () => void;
  /** Where letting go in the right edge zone takes the pane; without it the zone is not offered. */
  onDockDrop?: () => void;
  dockLabel?: string;
  children: ReactNode;
};

/**
 * A pane that floats over the page: moved by its header, resized from every edge and corner, expanded and shrunk, put into a
 * ready-made layout, and remembered for each kind of page. Moving and resizing write only `transform`, `width` and `height` on the
 * element once per animation frame and commit to the store on release, so React renders nothing while a finger or a mouse is down.
 * Everything has a keyboard way: arrows move it, Alt with arrows resizes it, Home puts it back, Enter expands or shrinks it.
 */
export default function FloatingFrame({ placements, scope, label, className = "", tile, frameRef, title, actions, menuExtras, onLayout, onClose, onDockDrop, dockLabel = "Drop to dock", children }: FloatingFrameProps) {
  const placed = usePlaced(placements, scope);
  const viewport = useViewport();
  const frame = useRef<HTMLElement>(null);
  const drag = useRef<{ x: number; y: number; box: FloatBox; edge: Edge | null; frame: number; moved: boolean } | null>(null);
  const settle = useRef<number | undefined>(undefined);
  const lastTap = useRef(0);
  const [snapping, setSnapping] = useState(false);
  const [menu, setMenu] = useState(false);
  const [moving, setMoving] = useState(false);
  const [easing, setEasing] = useState(false);

  const nav = typeof document === "undefined" ? 56 : navHeight();
  const box = clampFloat(placed?.box ?? defaultFloat(viewport, nav), viewport, nav);
  const expanded = Boolean(placed?.compact);

  useEffect(() => () => window.clearTimeout(settle.current), []);

  const paint = (el: HTMLElement, next: FloatBox) => {
    el.style.width = `${next.w}px`;
    el.style.height = `${next.h}px`;
    el.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
  };

  /** A change the owner asked for in one step (a layout, Expand): the pane glides there instead of jumping. */
  const place = (next: Placed) => {
    setEasing(true);
    window.clearTimeout(settle.current);
    settle.current = window.setTimeout(() => setEasing(false), 320);
    placements.place(scope, next);
  };

  const toggleExpanded = () => {
    if (placed?.compact) place({ box: clampFloat(placed.compact, viewport, nav) });
    else place({ box: expandedBox(viewport, nav), compact: box });
  };

  // A double tap can arrive as both a pointer pair and a `dblclick`; whichever comes first expands, the other must not undo it.
  const lastGesture = useRef(-Infinity);
  const expandByGesture = (at: number) => {
    if (at - lastGesture.current < GESTURE_GUARD_MS) return;
    lastGesture.current = at;
    toggleExpanded();
  };

  const apply = (layout: FloatLayout) => {
    place({ box: clampFloat(layout.place(viewport, nav), viewport, nav) });
    onLayout?.(layout);
    setMenu(false);
  };

  const begin = (event: PointerEvent<HTMLElement>, edge: Edge | null) => {
    if (event.button !== 0) return;
    if (edge === null && (event.target as HTMLElement).closest("button:not(.fl-grip), a, input, textarea")) return;
    drag.current = { x: event.clientX, y: event.clientY, box, edge, frame: 0, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    window.clearTimeout(settle.current);
    setEasing(false);
    setMoving(true);
  };

  /** Where the box is when the pointer is at (`x`, `y`): moved, or with the held edge dragged. */
  const to = (grab: NonNullable<typeof drag.current>, x: number, y: number): FloatBox => {
    const dx = x - grab.x;
    const dy = y - grab.y;
    return grab.edge ? resizeBox(grab.box, grab.edge, dx, dy, viewport, nav) : clampFloat({ ...grab.box, x: grab.box.x + dx, y: grab.box.y + dy }, viewport, nav);
  };

  const move = (event: PointerEvent<HTMLElement>) => {
    const grab = drag.current;
    const el = frame.current;
    if (!grab || !el) return;
    grab.moved = true;
    const at = { x: event.clientX, y: event.clientY };
    cancelAnimationFrame(grab.frame);
    grab.frame = requestAnimationFrame(() => paint(el, to(grab, at.x, at.y)));
    if (onDockDrop && !grab.edge) {
      const over = snapsToDock(at.x, viewport);
      if (over !== snapping) setSnapping(over);
    }
  };

  const end = (event: PointerEvent<HTMLElement>) => {
    const grab = drag.current;
    drag.current = null;
    setSnapping(false);
    settle.current = window.setTimeout(() => setMoving(false), SETTLE_MS);
    if (!grab) return;
    cancelAnimationFrame(grab.frame);
    if (!grab.moved || (event.clientX === grab.x && event.clientY === grab.y)) {
      // A double-click is the mouse's way to expand; a finger gets none from the browser while the header holds `touch-action: none`.
      if (!grab.edge && event.pointerType === "touch") {
        if (event.timeStamp - lastTap.current < DOUBLE_TAP_MS) expandByGesture(event.timeStamp);
        lastTap.current = event.timeStamp;
      }
      return;
    }
    if (onDockDrop && !grab.edge && snapsToDock(event.clientX, viewport)) {
      if (frame.current) frame.current.style.transform = "";
      onDockDrop();
      return;
    }
    placements.place(scope, { box: to(grab, event.clientX, event.clientY) });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const step = event.shiftKey ? NUDGE_BIG_PX : NUDGE_PX;
    const arrow = ARROWS[event.key];
    if (arrow) {
      event.preventDefault();
      const next = event.altKey ? resizeBox(box, "se", arrow[0] * step, arrow[1] * step, viewport, nav) : clampFloat({ ...box, x: box.x + arrow[0] * step, y: box.y + arrow[1] * step }, viewport, nav);
      placements.place(scope, { box: next });
    } else if (event.key === "Home") {
      event.preventDefault();
      place({ box: clampFloat(defaultFloat(viewport, nav), viewport, nav) });
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      toggleExpanded();
    }
  };

  const { opening, takeFocus, onKeyDown: onMenuKey } = useMenuFocus();
  const openLayouts = useCallback(
    (list: HTMLDivElement | null) => {
      takeFocus(list);
      return leaveMotion(list);
    },
    [takeFocus],
  );
  useDismiss(menu, (target) => target.closest(".fl-menu, .fl-lay") !== null, () => setMenu(false));

  return (
    <>
      {snapping && (
        <div className="fl-snap" aria-hidden="true">
          {dockLabel}
        </div>
      )}
      <aside
        ref={(element) => {
          frame.current = element;
          if (frameRef) frameRef.current = element;
        }}
        className={`fl-frame ${className}${moving ? " moving" : ""}${easing ? " easing" : ""}`.trim()}
        style={{ width: box.w, height: box.h, transform: `translate3d(${box.x}px, ${box.y}px, 0)` }}
        aria-label={label}
        data-tile={tile}
      >
        <div className="fl-h" onPointerDown={(event) => begin(event, null)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} onDoubleClick={(event) => !(event.target as HTMLElement).closest("button:not(.fl-grip), a") && expandByGesture(event.timeStamp)}>
          <button type="button" className="fl-grip" aria-label={`Move ${label}`} aria-description="Arrow keys move it, Alt with arrows resizes it" data-tip="Move: drag, or arrow keys. Alt with arrows resizes" onKeyDown={onKeyDown}>
            {title}
          </button>
          <span className="sp" />
          {actions}
          <button type="button" className="fl-lay k-chip sm" aria-expanded={menu} aria-label="Layouts" data-tip="Layouts" aria-haspopup="menu" onClick={(event) => (opening(event), setMenu(!menu))}>
            <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
              <rect x="2" y="3" width="12" height="10" rx="1.6" />
              <path d="M9.5 3v10" />
            </svg>
          </button>
          <button type="button" className="k-chip sm" aria-pressed={expanded} aria-label={expanded ? "Shrink" : "Expand"} data-tip={expanded ? "Shrink" : "Expand"} onClick={toggleExpanded}>
            <LineIcon name={expanded ? "shrink" : "expand"} size={14} />
          </button>
          <button type="button" className="fl-x" aria-label="Close" data-tip="Close" onClick={onClose}>
            <CloseIcon size={14} />
          </button>
        </div>
        {menu && (
          <div ref={openLayouts} className="fl-menu" role="menu" aria-label="Layouts" onKeyDown={onMenuKey}>
            <div className="grid">
              {LAYOUTS.map((layout) => (
                <button key={layout.id} type="button" role="menuitem" className="item" onClick={() => apply(layout)}>
                  <Thumb layout={layout} />
                  <b>{layout.label}</b>
                  <small>{layout.hint}</small>
                </button>
              ))}
            </div>
            {menuExtras?.(() => setMenu(false))}
            <p className="note">Each page remembers where you leave it.</p>
          </div>
        )}
        <div className="fl-body">{children}</div>
        {EDGES.map((edge) => (
          <div key={edge} className={`fl-rz ${edge}`} aria-hidden="true" onPointerDown={(event) => begin(event, edge)} onPointerMove={move} onPointerUp={end} onPointerCancel={end} />
        ))}
        <FestivalLayer />
      </aside>
    </>
  );
}
