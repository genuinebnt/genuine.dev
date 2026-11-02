"use client";

import { useEffect, useRef, useState } from "react";
import { observe, PACE_CHANGED_EVENT, personalMinutes, readPaceSamples, recordPaceSample, sampleOf, startTracker, type PaceTracker } from "./readingPace";
import { useScrollProgress } from "./useReadingPosition";

/**
 * Times the reader's own pass through `slug` and, when they leave, records it as one pace sample.
 * Measured from scroll progress alone; nothing is sent anywhere.
 */
export function useReadingPace(slug: string, readingMin: number | undefined) {
  const percent = useScrollProgress(slug);
  const tracker = useRef<PaceTracker | null>(null);

  useEffect(() => {
    tracker.current = tracker.current ? observe(tracker.current, percent, Date.now()) : startTracker(percent, Date.now());
  }, [percent]);

  useEffect(() => {
    const finish = () => {
      const read = tracker.current;
      tracker.current = null;
      const sample = read && readingMin ? sampleOf(read, slug, readingMin, Date.now()) : null;
      if (sample) recordPaceSample(sample);
    };
    // A page left open in the background is not being read; its time is closed out when the tab is hidden.
    const onVisibility = () => {
      if (document.hidden) finish();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", finish);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", finish);
      finish();
    };
  }, [slug, readingMin]);
}

/** "~N min for you" for a post of `readingMin` stock minutes, once this reader has enough reads; `null` before. */
export function usePersonalMinutes(readingMin: number): number | null {
  const [minutes, setMinutes] = useState<number | null>(null);
  useEffect(() => {
    const sync = () => setMinutes(personalMinutes(readPaceSamples(), readingMin));
    sync();
    window.addEventListener(PACE_CHANGED_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(PACE_CHANGED_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, [readingMin]);
  return minutes;
}
