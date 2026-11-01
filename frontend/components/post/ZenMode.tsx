"use client";

import { useEffect, useState } from "react";
import { applyTheme, resolveVariantForMode } from "../../lib/theme";
import type { ReadingPrefs } from "../../lib/siteExtras";
import { minutesLeft, paragraphAt, readProgress } from "../../lib/zen";

const PARAGRAPHS = ".px-lede, .px-body > p, .prose > p";
const CURRENT = "zcur";

/** Scroll progress, sampled once a frame. */
function useReadProgress(active: boolean): number {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const sample = () => {
      frame = 0;
      const el = document.documentElement;
      setProgress(readProgress(el.scrollTop, el.scrollHeight, el.clientHeight));
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(sample);
    };
    sample();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [active]);
  return progress;
}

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
  const progress = useReadProgress(active);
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
        <u style={{ width: `${progress}%` }} />
      </div>
    </>
  );
}
