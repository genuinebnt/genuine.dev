"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useAssistantOn } from "../../../lib/agent/available";
import { threadFromSearch, withoutHandoff } from "../../../lib/agent/handoff";
import { dockAvailable, openAssistant, restoreDock, setDockOpen, toggleDock, useDockOpen } from "../../../lib/agent/dock";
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

/**
 * The assistant (docs/redesign boards 10 and 16): a column the page makes room for on a desktop, a full-height sheet on a phone.
 * Never a window over the content. The header's ✦ button opens it; ⌘⇧A does too, and puts the cursor in the message box when it is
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
    const room = showing && !phone;
    if (room) document.documentElement.dataset.agDock = "open";
    else delete document.documentElement.dataset.agDock;
    return () => {
      delete document.documentElement.dataset.agDock;
    };
  }, [showing, phone]);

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

  return (
    <aside ref={box} className="ag-dk" aria-label="Assistant" data-tile="dock">
      <div className="ph">
        {mark}
        Assistant
        <span className="sp" />
        <button type="button" className="k-chip sm" aria-expanded={historyOpen} onClick={() => setHistoryOpen(!historyOpen)} data-tip={thread?.title}>
          History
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
  );
}
