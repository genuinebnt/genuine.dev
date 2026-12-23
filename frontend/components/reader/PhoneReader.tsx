"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { FestivalLayer } from "../FestivalLayer";
import type { Heading } from "../../lib/api";
import { jumpToHeading, leaveSheetFor } from "../../lib/jumpTo";
import { closeTopLayer } from "../../lib/layerHistory";
import { OPEN_CONTENTS_EVENT } from "../../lib/navigation";
import { minutesLeft } from "../../lib/postOutline";
import { useReadingBar } from "../../lib/phone";
import { CHROME_AT_START, readerChromeIsAway, setReaderChrome, stepReaderChrome } from "../../lib/readerChrome";
import type { Side } from "../../lib/panels";
import { useCurrentSection, useReadingFrame, useScrollProgress } from "../../lib/useReadingPosition";
import { ReaderScrub } from "./ReaderScrub";
import { useSideDrawers } from "./useSideDrawers";

/** What a tap uses for itself; anywhere else on the page it asks for the bars. */
const PRESSABLE = "a, button, summary, label, input, select, textarea, img, video, audio, mark, [role=button], [role=slider], [role=tab], [data-named], [data-field], .gl-term, .dw";
/** A smooth jump is on its way for about this long; what the page scrolls meanwhile is not the reader's. */
const JUMP_MS = 900;
/** How long the way back is offered after a jump. */
const RETURN_MS = 6000;
const HINT_KEY = "readerHintSeen";
const HINTS = ["Swipe right for the contents", "Tap the page for the controls"];
const HINT_MS = 3200;
/** From here on the text is read and only the end of the page is left. */
const DONE_SHARE = 0.985;

function PanelIcon({ side }: { side: Side }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="14" rx="2" />
      <path d={side === "left" ? "M4 5.5h5v13H4z" : "M15 5.5h5v13h-5z"} fill="currentColor" />
    </svg>
  );
}

/** One hint after the other, the first time this browser reads an article by touch. Nothing depends on having seen them. */
function useFirstHints(): string | null {
  const [at, setAt] = useState(-1);
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    try {
      if (localStorage.getItem(HINT_KEY)) return;
      localStorage.setItem(HINT_KEY, "1");
    } catch {
      return;
    }
    const timers = HINTS.map((_, index) => window.setTimeout(() => setAt(index), 1200 + index * HINT_MS));
    timers.push(window.setTimeout(() => setAt(-1), 1200 + HINTS.length * HINT_MS));
    return () => timers.forEach((timer) => window.clearTimeout(timer));
  }, []);
  return HINTS[at] ?? null;
}

/**
 * An article on a phone, held either way (Refresh board 55): the text alone, with a quiet line under it. A tap or a scroll up brings
 * the bars; the page's two side panels lie one swipe to either side. The header's own reading bar is `ReaderBar`.
 */
export function PhoneReader(props: { headings: Heading[]; readingMin?: number }) {
  return useReadingBar() ? <Reader {...props} /> : null;
}

function Reader({ headings, readingMin }: { headings: Heading[]; readingMin?: number }) {
  const router = useRouter();
  const scrim = useRef<HTMLDivElement>(null);
  const chrome = useRef(CHROME_AT_START);
  const lastY = useRef(0);
  const heldUntil = useRef(0);
  const [returnTo, setReturnTo] = useState<number | null>(null);
  const hint = useFirstHints();
  const progress = useScrollProgress();
  const current = useCurrentSection(headings);

  const setAway = useCallback((away: boolean) => {
    chrome.current = { away, up: 0 };
    setReaderChrome(away);
  }, []);
  const hideBars = useCallback(() => setAway(true), [setAway]);
  const drawers = useSideDrawers(scrim, hideBars);

  useReadingFrame(() => {
    const now = Math.max(0, window.scrollY);
    const from = lastY.current;
    lastY.current = now;
    // A jump, a drag of the line and the rubber band past the end are not the reader scrolling.
    const most = document.documentElement.scrollHeight - window.innerHeight;
    if (performance.now() < heldUntil.current || now === from || from > most) return;
    chrome.current = stepReaderChrome({ ...chrome.current, away: readerChromeIsAway() }, from, now);
    setReaderChrome(chrome.current.away);
  }, headings);
  useEffect(() => {
    lastY.current = window.scrollY;
    // Opened part of the way down, there is text to read and nothing to steer yet.
    if (window.scrollY > window.innerHeight) hideBars();
    return () => setReaderChrome(false);
  }, [hideBars]);

  useEffect(() => {
    if (returnTo === null) return;
    const timer = window.setTimeout(() => setReturnTo(null), RETURN_MS);
    return () => window.clearTimeout(timer);
  }, [returnTo]);

  const jump = useEffectEvent((id: string) => {
    setReturnTo(window.scrollY);
    heldUntil.current = performance.now() + JUMP_MS;
    if (drawers.side) leaveSheetFor(() => jumpToHeading(id));
    else jumpToHeading(id);
  });

  const openContents = useEffectEvent(() => drawers.open("left"));
  useEffect(() => {
    window.addEventListener(OPEN_CONTENTS_EVENT, openContents);
    return () => window.removeEventListener(OPEN_CONTENTS_EVENT, openContents);
  }, []);

  const tap = useEffectEvent((event: MouseEvent) => {
    // What is handled already, or opens in a new tab, is not the page's.
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const target = event.target as Element;
    const link = target.closest<HTMLAnchorElement>("a[href]");
    const inPanel = target.closest("[data-panel]") !== null;
    if (link?.getAttribute("href")?.startsWith("#")) {
      event.preventDefault();
      jump(decodeURIComponent(link.hash.slice(1)));
    } else if (link && inPanel && link.origin === location.origin && !link.target) {
      // The panel leaves first: it stands on an entry of its own in the browser's history.
      event.preventDefault();
      void closeTopLayer().then(() => router.push(link.pathname + link.search + link.hash));
    } else if (!inPanel && target.closest("[data-panel-main]") && !target.closest(PRESSABLE) && (getSelection()?.isCollapsed ?? true)) setAway(!readerChromeIsAway());
  });
  useEffect(() => {
    const room = scrim.current?.parentElement;
    room?.addEventListener("click", tap);
    return () => room?.removeEventListener("click", tap);
  }, []);

  const leftAt = (share: number) => (share >= DONE_SHARE ? "Done" : readingMin ? `${minutesLeft(readingMin, share * 100)} min left` : `${Math.round(share * 100)}%`);
  const section = headings[current]?.text ?? "";
  const away = drawers.side !== null;

  return (
    <>
      <div ref={scrim} className="rdr-scrim" data-on={away || undefined} onClick={drawers.close} aria-hidden="true" />
      <div className="rdr-foot" data-off={progress >= DONE_SHARE * 100 || away || undefined} aria-hidden="true">
        <span>{section}</span>
        <span>{leftAt(progress / 100)}</span>
      </div>
      <div className="rdr-bar" role="group" aria-label="Reading controls">
        <button type="button" className="rdr-ib" aria-label="On this page" aria-haspopup="dialog" onClick={() => drawers.open("left")}>
          <PanelIcon side="left" />
        </button>
        <ReaderScrub
          headings={headings}
          leftAt={leftAt}
          onScrubStart={() => {
            heldUntil.current = Infinity;
          }}
          onScrubEnd={(from) => {
            heldUntil.current = performance.now() + 200;
            if (Math.abs(from - window.scrollY) > window.innerHeight) setReturnTo(from);
          }}
        />
        <button type="button" className="rdr-ib" aria-label="Series and related" aria-haspopup="dialog" onClick={() => drawers.open("right")}>
          <PanelIcon side="right" />
        </button>
        <FestivalLayer />
      </div>
      <button
        type="button"
        className="rdr-pill"
        data-on={(returnTo !== null && !away) || undefined}
        inert={returnTo === null}
        onClick={() => {
          if (returnTo === null) return;
          heldUntil.current = performance.now() + JUMP_MS;
          window.scrollTo({ top: returnTo, behavior: "instant" });
          setReturnTo(null);
        }}
      >
        Back to where you were
      </button>
      <div className="rdr-pill hint" role="status" data-on={(hint !== null && returnTo === null && !away) || undefined}>
        {hint}
      </div>
    </>
  );
}
