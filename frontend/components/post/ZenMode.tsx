"use client";

import { PageLine } from "../ui/ProgressLine";
import { useEffect } from "react";
import { applyTheme, showInMode } from "../../lib/theme";
import type { ReadingPrefs } from "../../lib/siteExtras";
import { minutesLeft } from "../../lib/postOutline";
import { useScrollProgress } from "../../lib/useReadingPosition";
import { followPage } from "../../lib/pageFrame";
import { READING_TARGET_ID } from "../../lib/scrollProgress";
import { roomWidth } from "../../lib/room";
import { marginHoldsNotes, paragraphAt } from "../../lib/zen";

const PARAGRAPHS = ".px-lede, .px-body > p, .prose > p";
const CURRENT = "zcur";

/** Marks the paragraph being read, so CSS can dim the rest. */
function useFocusedParagraph(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let current: Element | null = null;
    const find = () => {
      const paragraphs = [...document.querySelectorAll(PARAGRAPHS)];
      const index = paragraphAt(
        paragraphs.map((p) => p.getBoundingClientRect()),
        window.innerHeight,
      );
      return paragraphs[index] ?? null;
    };
    const mark = (next: Element | null) => {
      if (next === current) return;
      current?.classList.remove(CURRENT);
      next?.classList.add(CURRENT);
      current = next;
    };
    const stop = followPage(find, mark);
    return () => {
      stop();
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
 * Zen's page colour. Night and Day are what the reader has in that mode;
 * Paper is Day with warm paper tokens over it (`html[data-zen-page="paper"]`).
 * Lives only while zen is on and this page is mounted, so it never follows the
 * reader to another page.
 */
function useZenPage(active: boolean, page: ReadingPrefs["zenPage"]) {
  useEffect(() => {
    if (!active || page === "site") return;
    const root = document.documentElement;
    showInMode(page === "night" ? "dark" : "light");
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
  hasBar,
  onExit,
}: {
  prefs: ReadingPrefs;
  title?: string;
  readingMin?: number;
  /** Not on a phone: its reading bar comes back with a tap and has the way out (`ReaderBar`). */
  hasBar: boolean;
  onExit: () => void;
}) {
  const active = prefs.focusMode;
  useZenMark(active);
  useMarginNotes(active, prefs.proseWidth);
  useFocusedParagraph(active && prefs.focusParagraph);
  useZenPage(active, prefs.zenPage);
  return active && hasBar ? <ZenBar title={title} readingMin={readingMin} onExit={onExit} /> : null;
}

function ZenBar({ title, readingMin, onExit }: { title?: string; readingMin?: number; onExit: () => void }) {
  const progress = useScrollProgress();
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
      <PageLine edge className="zen-line" />
    </>
  );
}
