"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import type { Heading } from "./api";
import { currentSection } from "./postOutline";
import { atPageEnd, flowRate, pageProgress, pageScroller, progressTipColor, READING_TARGET_ID, stripRush } from "./scrollProgress";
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
export function useReadingFrame(onFrame: () => void, key: unknown) {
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
    // Capture, because a pane's scroll does not bubble up to the window.
    window.addEventListener("scroll", schedule, { passive: true, capture: true });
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
  useReadingFrame(() => {
    const percent = Math.round(pageProgress());
    setMeasured((previous) => (previous.key === key && previous.percent === percent ? previous : { key, percent }));
  }, key);
  return measured.key === key ? measured.percent : 0;
}

/** Once the page has been still this long, the strip calms down. */
const RUSH_IDLE_MS = 120;

/** Runs the strip's flowing colours at `rate` times their own pace. */
function setFlowRate(strip: HTMLElement, rate: number) {
  for (const animation of strip.getAnimations({ subtree: true })) {
    if (animation instanceof CSSAnimation && animation.animationName === "hd-prog-flow") animation.updatePlaybackRate(rate);
  }
}

/**
 * Drives the page strip without re-rendering: the page's position is sampled once a frame and eased by elapsed time, then
 * written as `--sp` (0–1). `--tipc` is the glow's colour, `--rush` (0–1) how fast the page is moving, `data-filled` is there
 * once the page has been scrolled and `data-full` at its end.
 */
export function useScrollProgressLine(line: RefObject<HTMLElement | null>, key = "") {
  const position = useRef<Smoother | null>(null);
  const rush = useRef<Smoother | null>(null);
  const moved = useRef({ top: 0, at: 0, idle: 0 });
  useEffect(() => {
    const motion = moved.current;
    let rate = 1;
    position.current = createSmoother((value) => line.current?.style.setProperty("--sp", String(value)));
    rush.current = createSmoother((value) => {
      if (!line.current) return;
      line.current.style.setProperty("--rush", String(value));
      const next = flowRate(value);
      if (next !== rate) setFlowRate(line.current, (rate = next));
    });
    return () => {
      window.clearTimeout(motion.idle);
      position.current?.stop();
      rush.current?.stop();
    };
  }, [line]);
  // Another page starts at its own top: getting there is not scrolling.
  useEffect(() => {
    moved.current.at = 0;
  }, [key]);
  useReadingFrame(() => {
    const strip = line.current;
    if (!strip) return;
    const percent = pageProgress();
    strip.style.setProperty("--tipc", progressTipColor(percent));
    // Before the first scroll the tip has no strip behind it and is a stray dot at the screen edge.
    strip.toggleAttribute("data-filled", percent > 0);
    strip.toggleAttribute("data-full", atPageEnd(strip.hasAttribute("data-full"), percent));
    position.current?.set(percent / 100);

    const motion = moved.current;
    const top = pageScroller().scrollTop;
    const now = performance.now();
    // The first move after a rest has no speed yet: only the time since the last one is known.
    if (motion.at && now - motion.at < RUSH_IDLE_MS) rush.current?.set(stripRush(top - motion.top, now - motion.at));
    motion.top = top;
    motion.at = now;
    window.clearTimeout(motion.idle);
    motion.idle = window.setTimeout(() => rush.current?.set(0), RUSH_IDLE_MS);
  }, key);
}

/** The index of the section the reader is in (−1 before the first heading). */
export function useCurrentSection(headings: Heading[]): number {
  const [current, setCurrent] = useState(-1);
  useReadingFrame(() => {
    const tops = headings.map((h) => document.getElementById(h.id)?.getBoundingClientRect().top ?? Infinity);
    setCurrent(currentSection(tops, readingLine()));
  }, headings);
  return current;
}
