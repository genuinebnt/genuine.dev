"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";

type Rails = { left: boolean; right: boolean; toggleLeft: () => void; toggleRight: () => void };

const RailsContext = createContext<Rails>({ left: false, right: false, toggleLeft: () => {}, toggleRight: () => {} });

/** Which of the post page's rails are open. Outside a post page both read as closed. */
export const useRails = () => useContext(RailsContext);

/**
 * The post page's three columns: contents on the left, the article, the side panel on
 * the right. Either rail collapses (⌘B, ⌥⌘B, or the toggles in the article head) and
 * the article takes the room.
 */
export function PostFrame({ left, right, children }: { left: ReactNode; right: ReactNode; children: ReactNode }) {
  const [openLeft, setOpenLeft] = useState(true);
  const [openRight, setOpenRight] = useState(true);
  const [ready, setReady] = useState(false);

  // The owner's default (Settings → Appearance) sits on <html> before first paint; CSS
  // honours it until hydration, then this state takes over so the reader can still toggle.
  useEffect(() => {
    const shown = document.documentElement.dataset.postRails;
    if (shown === "none" || shown === "right") setOpenLeft(false);
    if (shown === "none" || shown === "contents-only") setOpenRight(false);
    setReady(true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.code !== "KeyB") return;
      e.preventDefault();
      if (e.altKey) setOpenRight((open) => !open);
      else setOpenLeft((open) => !open);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const rails: Rails = {
    left: openLeft,
    right: openRight,
    toggleLeft: () => setOpenLeft((open) => !open),
    toggleRight: () => setOpenRight((open) => !open),
  };

  return (
    <RailsContext.Provider value={rails}>
      <div className={`post-frame${ready ? " ready" : ""}${openLeft ? "" : " no-l"}${openRight ? "" : " no-r"}`}>
        <aside className={`post-rail l k-stag${openLeft ? "" : " off"}`} aria-label="Contents" aria-hidden={!openLeft}>
          {left}
        </aside>
        {children}
        <aside className={`post-rail r k-stag${openRight ? "" : " off"}`} aria-label="Series and related" aria-hidden={!openRight}>
          {right}
        </aside>
      </div>
    </RailsContext.Provider>
  );
}

/** The two panel toggles in the article head; the filled half shows whether that rail is open. */
export function RailToggles() {
  const { left, right, toggleLeft, toggleRight } = useRails();
  return (
    <span className="k-lay">
      <button type="button" className={left ? "on" : ""} onClick={toggleLeft} aria-pressed={left} aria-label="Toggle contents" data-tip="Toggle contents ⌘B">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
          <rect className="fillp" x="2.5" y="3.5" width="4" height="9" rx="1" fill="currentColor" stroke="none" />
          <path d="M6.5 2.5v11" />
        </svg>
      </button>
      <button type="button" className={right ? "on" : ""} onClick={toggleRight} aria-pressed={right} aria-label="Toggle side panel" data-tip="Toggle side panel ⌥⌘B">
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
          <rect x="1.5" y="2.5" width="13" height="11" rx="2" />
          <rect className="fillp" x="9.5" y="3.5" width="4" height="9" rx="1" fill="currentColor" stroke="none" />
          <path d="M9.5 2.5v11" />
        </svg>
      </button>
    </span>
  );
}
