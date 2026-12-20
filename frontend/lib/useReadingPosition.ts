"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import type { Heading } from "./api";
import { currentSection } from "./postOutline";
import { pageProgress, progressTipColor, READING_TARGET_ID } from "./scrollProgress";
import { createSmoother, type Smoother } from "./smoothScale";

/** How far below the header a heading counts as reached. */
const READING_LINE_OFFSET = 40;

function readingLine(): number {
  const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  return nav + READING_LINE_OFFSET;
}

/**
 * Runs `onFrame` now, whenever `key` changes, and once a frame while the page scrolls or resizes. The article
 * growing counts as resizing: images, fonts and late-rendered blocks change how far through it a reader is
 * without a scroll or a window resize, and the first measure can come before any of them.
 */
function useFrameSampler(onFrame: () => void, key: unknown) {
  const measure = useEffectEvent(onFrame);
  useEffect(() => {
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        measure();
      });
    };
    measure();
    // Capture phase: some article pages scroll inside a panel, not the window.
    window.addEventListener("scroll", schedule, { capture: true, passive: true });
    window.addEventListener("resize", schedule);
    window.addEventListener("load", schedule);
    const article = document.getElementById(READING_TARGET_ID);
    const growth = article ? new ResizeObserver(schedule) : null;
    if (article) growth?.observe(article);
    return () => {
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      window.removeEventListener("load", schedule);
      growth?.disconnect();
      if (frame) cancelAnimationFrame(frame);
    };
  }, [key]);
}

/**
 * How far through the page the reader is, 0–100, as the header bar, the contents rail
 * and zen all show it. `key` names the page measured, so a new page reads 0 until it is
 * measured rather than inheriting the last page's figure. Whole percents only, so a page
 * re-renders at most 100 times; bars ease between them with `SmoothFill`.
 */
export function useScrollProgress(key = ""): number {
  const [measured, setMeasured] = useState({ key, percent: 0 });
  useFrameSampler(() => {
    const percent = Math.round(pageProgress());
    setMeasured((previous) => (previous.key === key && previous.percent === percent ? previous : { key, percent }));
  }, key);
  return measured.key === key ? measured.percent : 0;
}

/**
 * Drives the header's progress line without re-rendering: the page's position is sampled once
 * a frame and eased by elapsed time, then written as `--sp` (0–1) and the tip colour.
 */
export function useScrollProgressLine(line: RefObject<HTMLElement | null>, key = "") {
  const smoother = useRef<Smoother | null>(null);
  useEffect(() => {
    smoother.current = createSmoother((value) => line.current?.style.setProperty("--sp", String(value)));
    return () => smoother.current?.stop();
  }, [line]);
  useFrameSampler(() => {
    const percent = pageProgress();
    line.current?.style.setProperty("--tipc", progressTipColor(percent));
    // The tip is the reader's place in an article: at the start, or on a page that is not one, it is a stray dot at the screen edge.
    const inArticle = document.getElementById(READING_TARGET_ID) !== null;
    line.current?.style.setProperty("--tip", inArticle && percent > 0 ? "1" : "0");
    smoother.current?.set(percent / 100);
  }, key);
}

/** The index of the section the reader is in (−1 before the first heading). */
export function useCurrentSection(headings: Heading[]): number {
  const [current, setCurrent] = useState(-1);
  useFrameSampler(() => {
    const tops = headings.map((h) => document.getElementById(h.id)?.getBoundingClientRect().top ?? Infinity);
    setCurrent(currentSection(tops, readingLine()));
  }, headings);
  return current;
}
