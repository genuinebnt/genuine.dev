"use client";

import { useEffect, useState } from "react";
import { observe, PACE_CHANGED_EVENT, personalMinutes, readPaceSamples, recordPaceSample, sampleOf, startTracker, type PaceTracker } from "./readingPace";
import { useScrollProgress } from "./useReadingPosition";

/** The read going on now, for whoever says how long it took before the reader has left. */
let reading: { slug: string; tracker: PaceTracker } | null = null;

/** The minutes this reader took for `slug`, now or the last time they read it whole; `null` when that is not known. */
export function minutesTaken(slug: string, readingMin: number): number | null {
  const now = reading?.slug === slug ? sampleOf(reading.tracker, slug, readingMin, Date.now()) : null;
  return now?.took ?? readPaceSamples().find((sample) => sample.slug === slug)?.took ?? null;
}

/**
 * Times the reader's own pass through `slug` and, when they leave, records it as one pace sample.
 * Measured from scroll progress alone; nothing is sent anywhere.
 */
export function useReadingPace(slug: string, readingMin: number | undefined) {
  const percent = useScrollProgress(slug);

  useEffect(() => {
    const now = Date.now();
    reading = { slug, tracker: reading?.slug === slug ? observe(reading.tracker, percent, now) : startTracker(percent, now) };
  }, [slug, percent]);

  useEffect(() => {
    const record = () => {
      const sample = reading?.slug === slug && readingMin ? sampleOf(reading.tracker, slug, readingMin, Date.now()) : null;
      if (sample) recordPaceSample(sample);
    };
    // A page left open in the background is not being read: what was read is kept, and the clock starts again when the reader is back.
    const onVisibility = () => {
      if (document.hidden) record();
      else if (reading?.slug === slug) reading = { slug, tracker: { ...reading.tracker, lastAt: Date.now() } };
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", record);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", record);
      record();
      reading = null;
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
