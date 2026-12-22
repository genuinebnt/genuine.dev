"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { displayTitle } from "../../lib/displayTitle";
import { postPath } from "../../lib/cmsPages";
import type { SeriesPart } from "../../lib/series";
import { swipeBetweenParts } from "../../lib/swipe";

const HINT_SEEN_KEY = "partSwipeHintSeen";

function hintAlreadySeen(): boolean {
  try {
    return localStorage.getItem(HINT_SEEN_KEY) === "1";
  } catch {
    return false;
  }
}

function rememberHintSeen() {
  try {
    localStorage.setItem(HINT_SEEN_KEY, "1");
  } catch {
    // Without storage the hint simply shows again next visit.
  }
}

/**
 * A slim bar on phones saying what comes next in the series ("Next · Part 4 · 6 min"), plus
 * the edge swipe between parts. The bar is also the swipe's visible hint and its non-gesture
 * fallback: both parts are one tap away, so nothing depends on the gesture or on motion.
 * It steps aside once the end-of-post "Up next" card is on screen.
 */
export function PartStepper({ previous, next, position, total }: { previous: SeriesPart | null; next: SeriesPart | null; position: number; total: number }) {
  const router = useRouter();
  const [endInView, setEndInView] = useState(false);
  const [hint, setHint] = useState(false);

  useEffect(() => {
    const end = document.getElementById("up-next");
    if (!end) return;
    const watch = new IntersectionObserver(([entry]) => setEndInView(entry.isIntersecting));
    watch.observe(end);
    return () => watch.disconnect();
  }, []);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;
    if (!hintAlreadySeen()) {
      setHint(true);
      rememberHintSeen();
    }
    let start: { x: number; y: number } | null = null;
    const onStart = (e: TouchEvent) => {
      start = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null;
    };
    const onEnd = (e: TouchEvent) => {
      const touch = e.changedTouches[0];
      if (!start || !touch) return;
      const swipe = swipeBetweenParts(start, { x: touch.clientX, y: touch.clientY }, window.innerWidth);
      start = null;
      const target = swipe === "previous" ? previous : swipe === "next" ? next : null;
      if (!target) return;
      router.push(postPath(target.slug));
    };
    document.addEventListener("touchstart", onStart, { passive: true });
    document.addEventListener("touchend", onEnd, { passive: true });
    return () => {
      document.removeEventListener("touchstart", onStart);
      document.removeEventListener("touchend", onEnd);
    };
  }, [previous, next, router]);

  if (!previous && !next) return null;
  return (
    <nav className={`pbar${endInView ? " away" : ""}`} aria-label="Series parts">
      {previous ? (
        <Link className="st" href={postPath(previous.slug)} aria-label={`Previous: part ${previous.part}, ${previous.title}`}>
          ‹
        </Link>
      ) : (
        <span className="st off" aria-hidden="true">
          ‹
        </span>
      )}
      {next ? (
        <Link className="nx" href={postPath(next.slug)}>
          <small>
            Next · Part {next.part} of {total} · {next.reading_min} min
          </small>
          <b>{displayTitle(next.title)}</b>
        </Link>
      ) : (
        <span className="nx">
          <small>Part {position} of {total}</small>
          <b>Last part of the series</b>
        </span>
      )}
      {hint && <em className="pbar-hint">Swipe in from the screen edge to change part</em>}
    </nav>
  );
}
