"use client";

import { useEffect, useRef } from "react";
import { festivalMoves, motionIsReduced, readMotionPrefs } from "../../lib/motion";
import { FestivalLayer } from "../FestivalLayer";

/** Where the one who travels waits before anything is typed, how far they come, and the letters that take them most of the way. */
const WAITS = 0.05;
const FAR = 0.92;
const LETTERS = 11;
/** Of what is left of the way, how much is gone after a second. */
const SPEED = 7;

/** The line under ⌘K's box, which a festival's traveller goes along as a reader types. On a plain day nothing is there. */
export function SearchRide({ typed }: { typed: number }) {
  const line = useRef<HTMLElement>(null);
  const at = useRef(WAITS);
  useEffect(() => {
    const to = WAITS + (FAR - WAITS) * (1 - Math.exp(-typed / LETTERS));
    const still = motionIsReduced() || !festivalMoves(readMotionPrefs());
    let frame = 0;
    let before = performance.now();
    const go = (now: number) => {
      at.current = still ? to : to + (at.current - to) * Math.exp((-(now - before) / 1000) * SPEED);
      before = now;
      if (Math.abs(to - at.current) < 0.0005) at.current = to;
      line.current?.style.setProperty("--sp", String(at.current));
      if (at.current !== to) frame = requestAnimationFrame(go);
    };
    if (document.documentElement.dataset.festival) go(before);
    return () => cancelAnimationFrame(frame);
  }, [typed]);
  return (
    <>
      <i ref={line} className="sp-ride" aria-hidden="true" />
      <FestivalLayer behind />
    </>
  );
}
