"use client";

import { SmoothFill } from "../SmoothFill";
import { useEffect } from "react";
import { applyTheme, resolveVariantForMode } from "../../lib/theme";
import type { ReadingPrefs } from "../../lib/siteExtras";
import { minutesLeft } from "../../lib/postOutline";
import { useScrollProgress } from "../../lib/useReadingPosition";
import { READING_TARGET_ID } from "../../lib/scrollProgress";
import { roomWidth } from "../../lib/room";
import { marginHoldsNotes, paragraphAt } from "../../lib/zen";

const PARAGRAPHS = ".px-lede, .px-body > p, .prose > p";
const CURRENT = "zcur";

/** Marks the paragraph being read, so CSS can dim the rest. */
function useFocusedParagraph(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let current: Element | null = null;
    const mark = () => {
      frame = 0;
      const paragraphs = [...document.querySelectorAll(PARAGRAPHS)];
      const index = paragraphAt(
        paragraphs.map((p) => p.getBoundingClientRect()),
        window.innerHeight,
      );
      const next = paragraphs[index] ?? null;
      if (next === current) return;
      current?.classList.remove(CURRENT);
      next?.classList.add(CURRENT);
      current = next;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(mark);
    };
    mark();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
      current?.classList.remove(CURRENT);
    };
  }, [active]);
}

/** Tells the stylesheet that a page with a reader is in zen (`html[data-zen]`). The stored preference alone holds on every page. */
function useZenMark(active: boolean) {
  useEffect(() => {
    if (!active) return;
    document.documentElement.dataset.zen = "";
    return () => {
      delete document.documentElement.dataset.zen;
    };
  }, [active]);
}

/** Tells the stylesheet whether the page has a margin for side notes (`html[data-margin-notes]`); without one they stay at the end. */
function useMarginNotes(active: boolean, proseWidth: ReadingPrefs["proseWidth"]) {
  useEffect(() => {
    if (!active) return;
    const root = document.documentElement;
    const observer = new ResizeObserver(() => {
      const words = document.querySelector(`#${READING_TARGET_ID} .px`);
      root.toggleAttribute("data-margin-notes", words !== null && marginHoldsNotes(roomWidth(), words.clientWidth));
    });
    observer.observe(document.body);
    return () => {
      observer.disconnect();
      root.removeAttribute("data-margin-notes");
    };
  }, [active, proseWidth]);
}

/**
 * Zen's page colour. Night and Day are the reader's own theme family in that mode;
 * Paper is Day with warm paper tokens over it (`html[data-zen-page="paper"]`).
 * Lives only while zen is on and this page is mounted, so it never follows the
 * reader to another page.
 */
function useZenPage(active: boolean, page: ReadingPrefs["zenPage"]) {
  useEffect(() => {
    if (!active || page === "site") return;
    const root = document.documentElement;
    window.__setTheme?.(resolveVariantForMode(page === "night" ? "dark" : "light"));
    // Also tells the boot script's system-mode listener to leave the page alone.
    root.dataset.zenPage = page;
    return () => {
      delete root.dataset.zenPage;
      applyTheme();
    };
  }, [active, page]);
}

/**
 * Zen reading (Zen board): the title bar with how far in and how long is left,
 * the progress line along the bottom, the page colour and the focused paragraph.
 * The pill and its settings stay with `ReadingTools`.
 */
export function ZenMode({
  prefs,
  title,
  readingMin,
  onExit,
}: {
  prefs: ReadingPrefs;
  title?: string;
  readingMin?: number;
  onExit: () => void;
}) {
  const active = prefs.focusMode;
  const progress = useScrollProgress();
  useZenMark(active);
  useMarginNotes(active, prefs.proseWidth);
  useFocusedParagraph(active && prefs.focusParagraph);
  useZenPage(active, prefs.zenPage);
  if (!active) return null;

  const left = readingMin ? minutesLeft(readingMin, progress) : null;
  return (
    <>
      <div className="zen-bar" role="status">
        <span>Zen</span>
        {title && <b>{title}</b>}
        <span>
          {Math.round(progress)}%{left !== null && ` · ${left} min left`}
        </span>
        <button type="button" className="k-btn ghost xs" onClick={onExit} aria-label="Leave zen (Esc)">
          Esc
        </button>
      </div>
      <div className="zprog" aria-hidden="true">
        <SmoothFill percent={progress} />
      </div>
    </>
  );
}
