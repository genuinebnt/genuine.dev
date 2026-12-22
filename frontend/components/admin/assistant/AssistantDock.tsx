"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { useAssistantOn } from "../../../lib/agent/available";
import { threadFromSearch, withoutHandoff } from "../../../lib/agent/handoff";
import { dockAvailable, dockPlacements, openAssistant, restoreDock, setDockMode, setDockOpen, toggleDock, useDockMode, useDockOpen } from "../../../lib/agent/dock";
import { pageKind } from "../../../lib/agent/looking";
import { shouldClose } from "../../../lib/agent/sheetDrag";
import { clampDockWidth, DOCK_DEFAULT_PX, saveDockWidth, savedDockWidth } from "../../../lib/agent/dockWidth";
import { PHONE_QUERY } from "../../../lib/phone";
import AgentMark from "../../ui/AgentMark";
import { Icon } from "./icons";
import FloatingFrame from "../../ui/FloatingFrame";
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
 * The assistant (docs/redesign boards 10 and 16, docs/AGENT-PLAN.md §52): a pane floating over the page on a desktop, a full-height
 * sheet on a phone. The pane moves, resizes, expands and takes ready-made layouts (`FloatingFrame`), shows the conversation history
 * beside the chat when it is wide, and remembers its place for each kind of page. "Dock beside the page" (or dropping it on the right
 * edge) turns it into the column the page makes room for; the Float button turns it back.
 * The header's ✦ button opens it; ⌘⇧A does too, and puts the cursor in the message box when it is
 * already open. It shows the same conversation as the Assistant page.
 */
export default function AssistantDock() {
  const pathname = usePathname();
  const on = useAssistantOn();
  const open = useDockOpen();
  const phone = usePhone();
  const { busy, historyOpen, setHistoryOpen, turns, thread, newChat } = useAssistantThread();
  const scope = pageKind(pathname);
  const box = useRef<HTMLElement>(null);
  const sheet = useRef<HTMLElement>(null);
  const press = useRef<{ y: number; at: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const [rendered, setRendered] = useState(false);
  const showing = on && open && dockAvailable(pathname);
  const mode = useDockMode();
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

  // The column's width is a property of the page, so the page's padding and the column read the same number.
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--ag-dock-w", `${savedDockWidth()}px`);
    return () => {
      root.style.removeProperty("--ag-dock-w");
    };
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
              <button type="button" className="ag-ibx" aria-label="New chat" disabled={busy || turns.length === 0} onPointerDown={(event) => event.stopPropagation()} onClick={newChat}>
                <Icon name="plus" size={17} />
              </button>
              <button type="button" className="ag-ibx" aria-label="History" aria-expanded={historyOpen} onPointerDown={(event) => event.stopPropagation()} onClick={() => setHistoryOpen(!historyOpen)}>
                <Icon name="history" size={17} />
              </button>
              <button type="button" className="ag-ibx" aria-label="Close the assistant" onPointerDown={(event) => event.stopPropagation()} onClick={() => setDockOpen(false)}>
                <Icon name="close" size={17} />
              </button>
            </div>
          </div>
          <DockChat phone />
        </section>
      </>
    );
  }

  const resizeDock = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    event.preventDefault();
    const root = document.documentElement;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    let width = box.current?.offsetWidth ?? DOCK_DEFAULT_PX;
    const move = (moved: globalThis.PointerEvent) => {
      width = clampDockWidth(window.innerWidth - moved.clientX);
      root.style.setProperty("--ag-dock-w", `${width}px`);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      saveDockWidth(width);
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  const header = (
    <>
      {mark}
      <span className="ttl">Assistant</span>
    </>
  );
  const tools = (
    <>
      <button type="button" className="ag-ibx" aria-label="New chat" data-tip="New chat" disabled={busy || turns.length === 0} onClick={newChat}>
        <Icon name="plus" />
      </button>
      <button type="button" className="ag-ibx" aria-label="History" data-tip={thread ? `History · ${thread.title}` : "History"} aria-expanded={historyOpen} onClick={() => setHistoryOpen(!historyOpen)}>
        <Icon name="history" />
      </button>
    </>
  );
  const asPage = (
    <Link className="ag-ibx" href="/admin/assistant" aria-label="Open as a page" data-tip="Open as a page" onClick={() => setDockOpen(false)}>
      <Icon name="open" />
    </Link>
  );

  if (floating) {
    return (
      <FloatingFrame
        placements={dockPlacements}
        scope={scope}
        label="Assistant"
        className="ag-fl"
        tile="dock-float"
        frameRef={box}
        title={header}
        actions={
          <>
            {tools}
            {asPage}
          </>
        }
        menuExtras={(close) => (
          <button
            type="button"
            role="menuitem"
            className="dock"
            onClick={() => {
              close();
              setDockMode("docked");
            }}
          >
            <b>Dock beside the page</b>
            <small>A column on the right; the page makes room</small>
          </button>
        )}
        onLayout={(layout) => setHistoryOpen(layout.roomForHistory)}
        onClose={() => setDockOpen(false)}
        onDockDrop={() => setDockMode("docked")}
        dockLabel="Drop to dock"
      >
        <DockChat phone={false} />
      </FloatingFrame>
    );
  }

  return (
    <aside ref={box} className="ag-dk" aria-label="Assistant" data-tile="dock">
      <div className="ag-dk-rz" role="separator" aria-orientation="vertical" aria-label="Resize the assistant" onPointerDown={resizeDock} />
      <div className="ph">
        {mark}
        Assistant
        <span className="sp" />
        {tools}
        <button type="button" className="ag-ibx" aria-label="Float over the page" data-tip="Float over the page" onClick={() => setDockMode("float")}>
          <Icon name="float" />
        </button>
        {asPage}
        <button type="button" className="ag-ibx" aria-label="Close the assistant" data-tip="Close" onClick={() => setDockOpen(false)}>
          <Icon name="close" />
        </button>
      </div>
      <DockChat phone={false} />
    </aside>
  );
}
