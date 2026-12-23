"use client";

import { useEffect, useEffectEvent, useRef, useState, type RefObject } from "react";
import type { Heading } from "./api";
import { currentSection } from "./postOutline";
import { followPage, type PagePlace } from "./pageFrame";
import { driveLine, type LineDriver } from "./progressLine";
import { stripRush } from "./scrollProgress";

/** How far below the header a heading counts as reached. */
const READING_LINE_OFFSET = 40;

function readingLine(): number {
  const nav = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--nav-h")) || 0;
  return nav + READING_LINE_OFFSET;
}

/**
 * Follows the page from a component (`followPage`): `read` measures, `write` gets what it measured. Runs now, whenever `key`
 * changes, and once a frame while the page moves.
 */
export function usePageFrame<Seen>(read: (place: PagePlace) => Seen, write: (seen: Seen, place: PagePlace) => void, key: unknown) {
  const measure = useEffectEvent(read);
  const change = useEffectEvent(write);
  useEffect(() => followPage((place) => measure(place), (seen, place) => change(seen, place)), [key]);
}

/**
 * How far through the page the reader is, 0–100, in words: the lines
 * themselves (`PageLine`) follow the page without a render. `key` names the page measured, so a new page reads 0 until it is
 * measured rather than inheriting the last page's figure. Whole percents only, so a page
 * re-renders at most 100 times. `step` asks for fewer still.
 */
export function useScrollProgress(key = "", step = 1): number {
  const [measured, setMeasured] = useState({ key, percent: 0 });
  usePageFrame(
    (place) => Math.round(place.percent / step) * step,
    (percent) => setMeasured((previous) => (previous.key === key && previous.percent === percent ? previous : { key, percent })),
    key,
  );
  return measured.key === key ? measured.percent : 0;
}

/** Once the page has been still this long, the line calms down. */
const RUSH_IDLE_MS = 120;

/**
 * Lets a progress line go along with the page, once a frame (`driveLine`), and livelier the faster the page moves. `held` shows each
 * place at once, for a line that is dragged.
 */
export function useScrollProgressLine(line: RefObject<HTMLElement | null>, key = "", held = false) {
  const driver = useRef<LineDriver | null>(null);
  const moved = useRef({ top: 0, at: 0, idle: 0 });
  useEffect(() => {
    const motion = moved.current;
    driver.current = line.current && driveLine(line.current);
    return () => {
      window.clearTimeout(motion.idle);
      driver.current?.stop();
    };
  }, [line]);
  // Another page starts at its own top: getting there is not scrolling.
  useEffect(() => {
    moved.current.at = 0;
  }, [key]);
  usePageFrame(() => null, (_, { percent, top }) => {
    driver.current?.show(percent, held);
    const motion = moved.current;
    const now = performance.now();
    // The first move after a rest has no speed yet: only the time since the last one is known.
    if (motion.at && now - motion.at < RUSH_IDLE_MS) driver.current?.rush(stripRush(top - motion.top, now - motion.at));
    motion.top = top;
    motion.at = now;
    window.clearTimeout(motion.idle);
    motion.idle = window.setTimeout(() => driver.current?.rush(0), RUSH_IDLE_MS);
  }, key);
}

/** The index of the section the reader is in (−1 before the first heading). */
export function useCurrentSection(headings: Heading[]): number {
  const [current, setCurrent] = useState(-1);
  usePageFrame(
    () => currentSection(headings.map((h) => document.getElementById(h.id)?.getBoundingClientRect().top ?? Infinity), readingLine()),
    setCurrent,
    headings,
  );
  return current;
}
