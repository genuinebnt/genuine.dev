"use client";

import { useEffect, useLayoutEffect, useOptimistic, useState } from "react";
import { LOADING_LINE_DELAY_MS, onLeaving } from "../../lib/navMotion";

/**
 * The path of the page the reader is on the way to, once that has been slow, and null otherwise. What the router says as a change of
 * page starts is said inside its transition, so an optimistic value lasts exactly as long: until the page is here, wherever a redirect
 * took it, or the change was given up.
 */
export function useSlowPage(): string | null {
  const [goingTo, setGoingTo] = useOptimistic<string | null>(null);
  const [slow, setSlow] = useState(false);
  const leaving = goingTo !== null;

  useEffect(() => onLeaving(setGoingTo), [setGoingTo]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setSlow(true), LOADING_LINE_DELAY_MS);
    return () => {
      clearTimeout(timer);
      setSlow(false);
    };
  }, [leaving]);

  const slowPage = slow ? goingTo : null;
  useLayoutEffect(() => {
    if (slowPage !== null) window.scrollTo({ top: 0, behavior: "instant" });
  }, [slowPage]);
  return slowPage;
}
