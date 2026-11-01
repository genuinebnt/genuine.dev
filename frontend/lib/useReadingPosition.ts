"use client";

import { useEffect, useEffectEvent, useState } from "react";
import type { Heading } from "./api";
import { currentSection } from "./postOutline";
import { pageProgress } from "./scrollProgress";

/** How far below the header a heading counts as reached. */
const READING_LINE_OFFSET = 40;

function readingLine(): number {
  const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  return nav + READING_LINE_OFFSET;
}

/** Runs `onFrame` now, whenever `key` changes, and once a frame while the page scrolls or resizes. */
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
    return () => {
      window.removeEventListener("scroll", schedule, { capture: true });
      window.removeEventListener("resize", schedule);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [key]);
}

/**
 * How far through the page the reader is, 0–100, as the header bar, the contents rail
 * and zen all show it. `key` names the page measured, so a new page reads 0 until it is
 * measured rather than inheriting the last page's figure.
 */
export function useScrollProgress(key = ""): number {
  const [measured, setMeasured] = useState({ key, progress: 0 });
  useFrameSampler(() => setMeasured({ key, progress: pageProgress() }), key);
  return measured.key === key ? measured.progress : 0;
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
