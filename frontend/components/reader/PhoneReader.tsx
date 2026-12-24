"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { FestivalLayer } from "../FestivalLayer";
import type { Heading } from "../../lib/api";
import { jumpToHeading, leaveSheetFor } from "../../lib/jumpTo";
import { closeTopLayer } from "../../lib/layerHistory";
import { OPEN_CONTENTS_EVENT, readableSlug } from "../../lib/navigation";
import { minutesLeft } from "../../lib/postOutline";
import { useReadingBar } from "../../lib/phone";
import { CHROME_AT_START, readerChromeIsAway, setReaderChrome, stepReaderChrome } from "../../lib/readerChrome";
import type { Side } from "../../lib/panels";
import { readingPlace } from "../../lib/resumeReading";
import { headingOver, holdPlace, offsetOf, type Place } from "../../lib/scrollMemory";
import { useCurrentSection, usePageFrame, useScrollProgress } from "../../lib/useReadingPosition";
import { ReaderScrub } from "./ReaderScrub";
import { useSideDrawers } from "./useSideDrawers";

/** What a tap uses for itself; anywhere else on the page it asks for the bars. */
const PRESSABLE = "a, button, summary, label, input, select, textarea, img, video, audio, mark, [role=button], [role=slider], [role=tab], [data-named], [data-field], .gl-term, .dw";
/** A smooth jump is on its way for about this long; what the page scrolls meanwhile is not the reader's. */
const JUMP_MS = 900;
/** How long the way back after a jump is offered in words. It stays as an arrow until the reader has read on from where they landed. */
const RETURN_MS = 6000;
const READ_ON_SCREENS = 2;
/** Holds how many of them this browser has shown. */
const HINT_KEY = "readerHintsSeen";
/** In the order they are met, each said when it first helps. */
const HINTS = ["Tap the page for the controls", "Swipe right for the contents"];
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

/**
 * How to steer, said the first time this browser reads an article by touch: a tap once the bars have left, the swipe at the first new
 * section after that. Nothing depends on having seen them.
 */
function useFirstHints(barsLeft: boolean, section: number): string | null {
  const [next, setNext] = useState(HINTS.length);
  const [shown, setShown] = useState<string | null>(null);
  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    try {
      setNext(Number(localStorage.getItem(HINT_KEY) ?? 0));
    } catch {
      // Without storage they would come back on every page.
    }
  }, []);
  const due = shown === null && ((next === 0 && barsLeft) || (next === 1 && section > 0));
  useEffect(() => {
    if (!due) return;
    setShown(HINTS[next]);
    setNext(next + 1);
    localStorage.setItem(HINT_KEY, String(next + 1));
  }, [due, next]);
  useEffect(() => {
    if (shown === null) return;
    const timer = window.setTimeout(() => setShown(null), HINT_MS);
    return () => window.clearTimeout(timer);
  }, [shown]);
  return shown;
}

/** How far down the opening of an article goes, in screens: further on the reader has chosen to read it from there. */
const OPENING_SCREENS = 1.2;

/** Where this reader stopped the last time, offered while they are at the article's opening. */
function useGoOn(): { place: Place; /** The id of the section it is in. */ in: string | null } | null {
  const slug = readableSlug(usePathname());
  const [stopped, setStopped] = useState<{ place: Place; in: string | null } | null>(null);
  const [offered, setOffered] = useState(false);
  useEffect(() => {
    const place = slug === null ? null : readingPlace(slug);
    setStopped(place && { place, in: headingOver(place) });
  }, [slug]);
  usePageFrame(
    () => (stopped ? offsetOf(stopped.place) : null),
    (to, { top }) => {
      const opening = window.innerHeight * OPENING_SCREENS;
      setOffered(to !== null && to > opening && top < opening);
    },
    stopped,
  );
  return offered ? stopped : null;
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
  const [returnSmall, setReturnSmall] = useState(false);
  /** How far the reader has scrolled since the jump, in pixels. */
  const readOn = useRef(0);
  const progress = useScrollProgress();
  const current = useCurrentSection(headings);
  const [barsLeft, setBarsLeft] = useState(false);
  const hint = useFirstHints(barsLeft, current);

  const goOn = useGoOn();
  const stoppedIn = headings.find(({ id }) => id === goOn?.in)?.text;

  const setAway = useCallback((away: boolean) => {
    chrome.current = { away, up: 0 };
    setReaderChrome(away);
  }, []);
  const hideBars = useCallback(() => setAway(true), [setAway]);
  const drawers = useSideDrawers(scrim, hideBars);

  usePageFrame(() => null, (_, { top, most }) => {
    const now = Math.max(0, top);
    const from = lastY.current;
    lastY.current = now;
    // A jump, a drag of the line and the rubber band past the end are not the reader scrolling.
    if (performance.now() < heldUntil.current || now === from || from > most) return;
    chrome.current = stepReaderChrome({ ...chrome.current, away: readerChromeIsAway() }, from, now);
    setReaderChrome(chrome.current.away);
    if (chrome.current.away) setBarsLeft(true);
    readOn.current += Math.abs(now - from);
    if (readOn.current > window.innerHeight * READ_ON_SCREENS) setReturnTo(null);
  }, headings);
  useEffect(() => {
    lastY.current = window.scrollY;
    // Opened part of the way down, there is text to read and nothing to steer yet.
    if (window.scrollY > window.innerHeight) hideBars();
    return () => setReaderChrome(false);
  }, [hideBars]);

  // The page is laid out anew and brought back to its place, which is not scrolling either.
  useEffect(() => {
    const hold = () => {
      heldUntil.current = performance.now() + JUMP_MS;
    };
    window.addEventListener("reading-prefs-updated", hold);
    return () => window.removeEventListener("reading-prefs-updated", hold);
  }, []);

  useEffect(() => {
    if (returnTo === null) return;
    readOn.current = 0;
    setReturnSmall(false);
    const timer = window.setTimeout(() => setReturnSmall(true), RETURN_MS);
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
        data-small={returnSmall || undefined}
        aria-label="Back to where you were"
        inert={returnTo === null}
        onClick={() => {
          if (returnTo === null) return;
          heldUntil.current = performance.now() + JUMP_MS;
          window.scrollTo({ top: returnTo, behavior: "instant" });
          setReturnTo(null);
        }}
      >
        <span>Back to where you were</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
        </svg>
      </button>
      <button
        type="button"
        className="rdr-pill"
        data-on={(goOn !== null && returnTo === null && !away) || undefined}
        inert={goOn === null}
        onClick={() => {
          if (goOn === null) return;
          heldUntil.current = performance.now() + JUMP_MS;
          hideBars();
          holdPlace(goOn.place);
        }}
      >
        <span>{stoppedIn ? `Go on at ${stoppedIn}` : "Go on where you stopped"}</span>
      </button>
      <div className="rdr-pill hint" role="status" data-on={(hint !== null && returnTo === null && goOn === null && !away) || undefined}>
        {hint}
      </div>
    </>
  );
}
