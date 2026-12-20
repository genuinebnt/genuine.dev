"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useReducer, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { adminGetAiFeatures } from "../../../lib/admin/client";
import { DEFAULT_STATE, isPhone, readState, reduce, sizeOf, snapPoint, writeState, type PanelMode, type PanelState } from "../../../lib/floating/panel";
import { FLOAT_CLEAR_CHANGED, clampPoint, dragStarted, nudgeForKey, placeFromPoint, pointFromPlace, type Point, type Size, type Viewport } from "../../../lib/floating/placement";
import AssistantChat from "./AssistantChat";
import { useAssistantThread } from "./AssistantProvider";

/** The Assistant page is the chat itself, and the login page has no assistant to open. */
const HIDDEN_ON = ["/admin/assistant", "/admin/login"];

/** The window minus the header above and any bar marked `data-float-clear` along the bottom (the editor's status bar), which the launcher must not cover. */
function viewport(): Viewport {
  const header = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h"));
  const bottomBar = document.querySelector<HTMLElement>("[data-float-clear]")?.offsetHeight ?? 0;
  return { width: window.innerWidth, height: window.innerHeight - bottomBar, top: Number.isFinite(header) ? header : 0 };
}

function Spark({ size = 14 }: { size?: number }) {
  return (
    <span className="ai-spark" style={{ width: size, height: size }}>
      <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
        <path d="M8 1.5 9.4 6.6 14.5 8 9.4 9.4 8 14.5 6.6 9.4 1.5 8 6.6 6.6z" />
      </svg>
    </span>
  );
}

/**
 * The assistant's floating panel (docs/AGENT-PLAN.md §52, board "Assistant · floating panel"): a launcher that opens a compact or
 * expanded panel above every admin page, dragged by its header, settling against an edge, kept across pages while pinned. It shows
 * the same thread as the Assistant page. Moves with `transform` only, one write per frame; the size changes only when the state does.
 */
export default function FloatingAssistant() {
  const pathname = usePathname();
  const [state, dispatch] = useReducer(reduce, DEFAULT_STATE);
  const [ready, setReady] = useState(false);
  const [available, setAvailable] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [phone, setPhone] = useState(false);
  const [vpSeen, setVpSeen] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const press = useRef<{ pointer: Point; origin: Point; moved: boolean } | null>(null);
  const frame = useRef<number | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const { busy, turns, thread, historyOpen, setHistoryOpen } = useAssistantThread();

  // What the owner left: state and place per browser.
  useEffect(() => {
    const stored = readState();
    if (stored) dispatch({ type: "restore", state: stored });
    setReady(true);
  }, []);

  useEffect(() => {
    if (ready) writeState(state);
  }, [ready, state]);

  // The launcher is for owners who switched the assistant on.
  useEffect(() => {
    let alive = true;
    adminGetAiFeatures()
      .then((features) => alive && setAvailable(features.features.some((f) => f.feature === "agent" && f.on)))
      .catch(() => alive && setAvailable(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    dispatch({ type: "navigated" });
  }, [pathname]);

  useEffect(() => {
    const onViewportChange = () => setVpSeen((n) => n + 1);
    window.addEventListener("resize", onViewportChange);
    window.addEventListener(FLOAT_CLEAR_CHANGED, onViewportChange);
    return () => {
      window.removeEventListener("resize", onViewportChange);
      window.removeEventListener(FLOAT_CLEAR_CHANGED, onViewportChange);
    };
  }, []);

  const hidden = !available || HIDDEN_ON.includes(pathname);

  // Place it. Runs when the state, the window or the content that decides its size changes, never while a drag is moving it.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el || !ready || hidden) return;
    const vp = viewport();
    const onPhone = isPhone(vp);
    setPhone(onPhone);
    if (onPhone) {
      el.style.transform = "none";
      return;
    }
    const size = sizeOf(state.mode, vp);
    const point = clampPoint(pointFromPlace(state.place, size, vp), size, vp);
    el.style.width = `${size.width}px`;
    el.style.height = `${size.height}px`;
    el.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
  }, [state.mode, state.place, ready, hidden, vpSeen]);

  // ⌘⇧A opens it or, when open, puts focus back in the composer; Esc puts it away unless a run is going (Esc stops that).
  useEffect(() => {
    if (hidden) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
        if (state.mode === "launcher") dispatch({ type: "open" });
        else box.current?.querySelector<HTMLTextAreaElement>("textarea")?.focus();
      } else if (event.key === "Escape" && state.mode !== "launcher" && !busy && box.current?.contains(document.activeElement)) {
        dispatch({ type: "minimise" });
        opener.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hidden, state.mode, busy]);

  const sizeNow = useCallback((mode: PanelMode): Size => sizeOf(mode, viewport()), []);

  const onPointerDown = (event: PointerEvent<HTMLElement>) => {
    if (phone || event.button !== 0) return;
    const el = box.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    press.current = { pointer: { x: event.clientX, y: event.clientY }, origin: { x: rect.left, y: rect.top }, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: PointerEvent<HTMLElement>) => {
    const start = press.current;
    const el = box.current;
    if (!start || !el) return;
    const dx = event.clientX - start.pointer.x;
    const dy = event.clientY - start.pointer.y;
    if (!start.moved) {
      if (!dragStarted(dx, dy)) return;
      start.moved = true;
      setDragging(true);
      el.style.willChange = "transform";
    }
    const next = { x: start.origin.x + dx, y: start.origin.y + dy };
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const vp = viewport();
      const point = clampPoint(next, sizeNow(state.mode), vp);
      el.style.transform = `translate3d(${point.x}px, ${point.y}px, 0)`;
    });
  };

  const finishDrag = (event: PointerEvent<HTMLElement>) => {
    const start = press.current;
    const el = box.current;
    press.current = null;
    if (!start || !el) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    if (frame.current !== null) {
      cancelAnimationFrame(frame.current);
      frame.current = null;
    }
    if (!start.moved) return;
    setDragging(false);
    const vp = viewport();
    const size = sizeNow(state.mode);
    const settled = snapPoint({ x: start.origin.x + event.clientX - start.pointer.x, y: start.origin.y + event.clientY - start.pointer.y }, size, vp);
    dispatch({ type: "moveTo", place: placeFromPoint(settled, size, vp) });
    // Dropping the compositor hint a moment after release keeps the settle smooth.
    window.setTimeout(() => {
      el.style.willChange = "";
    }, 150);
  };

  const onHandleKey = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Home") {
      event.preventDefault();
      dispatch({ type: "reset" });
      return;
    }
    const step = nudgeForKey(event.key, event.shiftKey);
    const el = box.current;
    if (!step || !el) return;
    event.preventDefault();
    const vp = viewport();
    const size = sizeNow(state.mode);
    const current = clampPoint(pointFromPlace(state.place, size, vp), size, vp);
    const next = clampPoint({ x: current.x + step.x, y: current.y + step.y }, size, vp);
    dispatch({ type: "moveTo", place: placeFromPoint(next, size, vp) });
  };

  if (hidden || !ready) return null;

  const waiting = turns.reduce((count, turn) => count + (turn.role === "bot" ? turn.view.pending.filter((item) => item.kind === "owner").length : 0), 0);
  const open = state.mode !== "launcher";
  const classes = `ag-fl ${state.mode}${phone ? " phone" : ""}${dragging ? " dragging" : ""}`;

  return (
    <div ref={box} className={classes} data-state={state.mode}>
      {open ? (
        <section className="ag-fp" role="complementary" aria-label="Assistant">
          <div className="gh" onDoubleClick={() => dispatch({ type: "toggleExpanded" })}>
            <button
              type="button"
              className="gr"
              aria-label="Move the assistant (arrow keys move it, Home puts it back)"
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              onKeyDown={onHandleKey}
            >
              ⋮⋮
            </button>
            <Spark />
            <b className="ttl">{thread?.title ?? "Assistant"}</b>
            <span className="sp" />
            <button type="button" className={historyOpen ? "on" : ""} aria-label="Conversations" aria-expanded={historyOpen} data-tip="Conversations" onClick={() => setHistoryOpen(!historyOpen)}>
              ☰
            </button>
            <button
              type="button"
              className={state.pinned ? "on" : ""}
              aria-label={state.pinned ? "Unpin, so it closes when you go to another page" : "Pin, so it follows you to other pages"}
              aria-pressed={state.pinned}
              data-tip={state.pinned ? "Pinned: follows you to other pages" : "Pin to follow you to other pages"}
              onClick={() => dispatch({ type: "togglePin" })}
            >
              ●
            </button>
            {!phone && (
              <button type="button" aria-label={state.mode === "expanded" ? "Make it smaller" : "Make it larger"} onClick={() => dispatch({ type: "toggleExpanded" })}>
                {state.mode === "expanded" ? "⤡" : "⤢"}
              </button>
            )}
            <button type="button" aria-label="Minimise" onClick={() => dispatch({ type: "minimise" })}>
              –
            </button>
          </div>
          <AssistantChat autoFocus />
        </section>
      ) : (
        <button
          type="button"
          className="ag-lch"
          aria-label={waiting > 0 ? `Open the assistant, ${waiting} waiting for your answer` : "Open the assistant"}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={(event) => {
            const moved = press.current?.moved ?? false;
            finishDrag(event);
            if (!moved) {
              opener.current = event.currentTarget;
              dispatch({ type: "open" });
            }
          }}
          onPointerCancel={finishDrag}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              opener.current = event.currentTarget;
              dispatch({ type: "open" });
            } else onHandleKey(event);
          }}
        >
          <Spark size={16} />
          {waiting > 0 && <span className="cnt">{waiting}</span>}
        </button>
      )}
    </div>
  );
}

export type { PanelState };
