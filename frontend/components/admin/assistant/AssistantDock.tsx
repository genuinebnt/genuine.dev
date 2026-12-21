"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useAssistantOn } from "../../../lib/agent/available";
import { threadFromSearch, withoutHandoff } from "../../../lib/agent/handoff";
import { dockAvailable, openAssistant, restoreDock, setDockMode, setDockOpen, setFloatBox, toggleDock, useDockMode, useDockOpen, useFloatBox } from "../../../lib/agent/dock";
import { clampFloat, defaultFloat, snapsToDock, type FloatBox } from "../../../lib/agent/dockFloat";
import { shouldClose } from "../../../lib/agent/sheetDrag";
import { PHONE_QUERY } from "../../../lib/phone";
import AgentMark from "../../ui/AgentMark";
import { useLayer } from "../../../hooks/useLayer";
import { useFocusTrap } from "../../ui/useFocusTrap";
import DockChat from "./DockChat";
import { useAssistantThread } from "./AssistantProvider";

function usePhone(): boolean {
  const [phone, setPhone] = useState(false);
  useEffect(() => {
    const query = window.matchMedia(PHONE_QUERY);
    const sync = () => setPhone(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return phone;
}

/** The header's height; a floating panel stays below it. */
function navHeight(): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 56;
}

function useViewport() {
  const [size, setSize] = useState({ width: 1440, height: 900 });
  useEffect(() => {
    const sync = () => setSize({ width: window.innerWidth, height: window.innerHeight });
    sync();
    window.addEventListener("resize", sync);
    return () => window.removeEventListener("resize", sync);
  }, []);
  return size;
}

/**
 * The assistant (docs/redesign boards 10 and 16): a column the page makes room for on a desktop, a full-height sheet on a phone.
 * Docked on the right by default. A desktop can pull it free by its header and let it float over the page (board 16, "Pulled free");
 * dropping it on the right edge, or "Dock right", attaches it again. Dragging moves a GPU layer (`transform`), never the layout.
 * The header's ✦ button opens it; ⌘⇧A does too, and puts the cursor in the message box when it is
 * already open. It shows the same conversation as the Assistant page.
 */
export default function AssistantDock() {
  const pathname = usePathname();
  const on = useAssistantOn();
  const open = useDockOpen();
  const phone = usePhone();
  const { busy, historyOpen, setHistoryOpen, turns, thread } = useAssistantThread();
  const box = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const press = useRef<{ y: number; at: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [rendered, setRendered] = useState(false);
  const showing = on && open && dockAvailable(pathname);
  const mode = useDockMode();
  const stored = useFloatBox();
  const viewport = useViewport();
  const lift = useRef<{ x: number; y: number; box: FloatBox; frame: number; snap: boolean } | null>(null);
  const [snapping, setSnapping] = useState(false);
  const floating = mode === "float" && !phone;

  useEffect(() => {
    restoreDock();
    setRendered(true);
    // A link handed over from the other device opens the same conversation here, once.
    const thread = threadFromSearch(window.location.search);
    if (thread) {
      openAssistant({ thread });
      window.history.replaceState(null, "", `${window.location.pathname}${withoutHandoff(window.location.search)}${window.location.hash}`);
    }
  }, []);

  // The page makes room only beside the panel; a sheet covers the page and leaves it where it is.
  useEffect(() => {
    const room = showing && !phone && !floating;
    if (room) document.documentElement.dataset.agDock = "open";
    else delete document.documentElement.dataset.agDock;
    return () => {
      delete document.documentElement.dataset.agDock;
    };
  }, [showing, phone, floating]);

  // A sheet left open would cover the page it was opened from, so moving on puts it away.
  const lastPath = useRef(pathname);
  useEffect(() => {
    if (lastPath.current !== pathname && phone) setDockOpen(false);
    lastPath.current = pathname;
  }, [pathname, phone]);

  useEffect(() => {
    if (!on) return;
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.shiftKey && event.key.toLowerCase() === "a") {
        event.preventDefault();
        if (!dockAvailable(pathname)) return;
        if (open) (box.current ?? sheet.current)?.querySelector<HTMLElement>("textarea, input")?.focus();
        else toggleDock();
      } else if (event.key === "Escape" && open && !busy && (box.current ?? sheet.current)?.contains(document.activeElement)) {
        setDockOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [on, open, busy, pathname]);

  // Opening on a desktop puts the cursor where the owner types. A phone waits for a tap: the keyboard would hide the sheet.
  useEffect(() => {
    if (showing && !phone && rendered) box.current?.querySelector<HTMLElement>("textarea")?.focus({ preventScroll: true });
  }, [showing, phone, rendered]);

  useFocusTrap(sheet);
  // The phone's sheet is a layer: Back closes it. The desktop dock is a docked panel, not an overlay.
  useLayer(Boolean(showing && rendered && phone), () => setDockOpen(false));

  if (!showing || !rendered) return null;

  const state = busy ? "working" : turns.some((turn) => turn.role === "bot" && turn.view.pending.some((item) => item.kind === "owner")) ? "needs-you" : "idle";
  const mark = <AgentMark state={state === "working" ? "thinking" : state} />;

  const startDrag = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    press.current = { y: event.clientY, at: event.timeStamp };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };
  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const start = press.current;
    const el = sheet.current;
    if (!start || !el) return;
    el.style.transform = `translateY(${Math.max(0, event.clientY - start.y)}px)`;
  };
  const endDrag = (event: PointerEvent<HTMLElement>) => {
    const start = press.current;
    const el = sheet.current;
    press.current = null;
    setDragging(false);
    if (!start || !el) return;
    const distance = event.clientY - start.y;
    el.style.transform = "";
    if (shouldClose(distance, event.timeStamp - start.at)) setDockOpen(false);
  };

  const place = floating ? clampFloat(stored ?? defaultFloat(viewport, navHeight()), viewport, navHeight()) : null;

  const startLift = (event: PointerEvent<HTMLElement>) => {
    if (!floating || !place || event.button !== 0 || (event.target as HTMLElement).closest("button, a")) return;
    lift.current = { x: event.clientX, y: event.clientY, box: place, frame: 0, snap: false };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.classList.add("lifted");
  };
  const moveLift = (event: PointerEvent<HTMLElement>) => {
    const grab = lift.current;
    const el = box.current;
    if (!grab || !el) return;
    const at = { x: event.clientX, y: event.clientY };
    cancelAnimationFrame(grab.frame);
    grab.frame = requestAnimationFrame(() => {
      const next = clampFloat({ ...grab.box, x: grab.box.x + at.x - grab.x, y: grab.box.y + at.y - grab.y }, viewport, navHeight());
      el.style.transform = `translate3d(${next.x}px, ${next.y}px, 0)`;
    });
    const snap = snapsToDock(at.x, viewport);
    if (snap !== grab.snap) {
      grab.snap = snap;
      setSnapping(snap);
    }
  };
  const endLift = (event: PointerEvent<HTMLElement>) => {
    const grab = lift.current;
    lift.current = null;
    event.currentTarget.classList.remove("lifted");
    setSnapping(false);
    if (!grab) return;
    cancelAnimationFrame(grab.frame);
    if (event.clientX === grab.x && event.clientY === grab.y) return;
    if (snapsToDock(event.clientX, viewport)) {
      if (box.current) box.current.style.transform = "";
      setDockMode("docked");
      return;
    }
    setFloatBox(clampFloat({ ...grab.box, x: grab.box.x + event.clientX - grab.x, y: grab.box.y + event.clientY - grab.y }, viewport, navHeight()));
  };

  if (phone) {
    return (
      <>
        <div className="ag-scrim" onClick={() => setDockOpen(false)} aria-hidden="true" />
        <section ref={sheet} className={`ag-sheet${dragging ? " dragging" : ""}`} role="dialog" aria-modal="true" aria-label="Assistant" data-tile="sheet">
          <div className="gh" onPointerDown={startDrag} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag}>
            <div className="grab" />
            <div className="sh">
              <b>Assistant</b>
              <span className="sp" />
              <button type="button" className="k-chip sm" aria-expanded={historyOpen} onPointerDown={(event) => event.stopPropagation()} onClick={() => setHistoryOpen(!historyOpen)}>
                History
              </button>
              <button type="button" className="ag-ibx" aria-label="Close the assistant" onPointerDown={(event) => event.stopPropagation()} onClick={() => setDockOpen(false)}>
                ×
              </button>
            </div>
          </div>
          <DockChat phone />
        </section>
      </>
    );
  }

  const style = place ? { width: place.w, height: place.h, transform: `translate3d(${place.x}px, ${place.y}px, 0)` } : undefined;

  return (
    <>
      {snapping && <div className="ag-snap" aria-hidden="true">Drop to dock</div>}
      <aside ref={box} className={`ag-dk${floating ? " is-float" : ""}`} style={style} aria-label="Assistant" data-tile={floating ? "dock-float" : "dock"}>
        <div className="ph" onPointerDown={startLift} onPointerMove={moveLift} onPointerUp={endLift} onPointerCancel={endLift}>
          {mark}
          Assistant
          <span className="sp" />
          <button type="button" className="k-chip sm" aria-expanded={historyOpen} onClick={() => setHistoryOpen(!historyOpen)} data-tip={thread?.title}>
            History
          </button>
          <button type="button" className="k-chip sm" aria-label={floating ? "Dock right" : "Float over the page"} onClick={() => setDockMode(floating ? "docked" : "float")} data-tip={floating ? "Dock right" : "Float over the page"}>
            {floating ? "⇥" : "⇱"}
          </button>
          <Link className="k-chip sm" href="/admin/assistant" onClick={() => setDockOpen(false)}>
            ⇤ Undock to page
          </Link>
          <button type="button" className="ag-ibx" aria-label="Close the assistant" onClick={() => setDockOpen(false)}>
            ×
          </button>
        </div>
        <DockChat phone={false} />
      </aside>
    </>
  );
}
