"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import { PULL_HOLD, mayStartPull, phaseOfPull, pullDistance, scrolledBelowTop, type PullPhase } from "../lib/pullToRefresh";

/** How long the tick stays after a refresh before the mark goes away. */
const DONE_MS = 700;
/** A refresh shorter than this still shows the mark working, so it never flickers. */
const MIN_REFRESH_MS = 400;

export interface PullState {
  phase: PullPhase;
  /** How far the page is pulled down, in px. */
  distance: number;
}

/**
 * Pull to refresh for one live list (M344): touch only, from the top edge, no scroll chaining. While the finger is down `distance`
 * follows it; letting go past the line runs `onRefresh` and holds the mark until it settles. `rootRef` is the wrapper that is pulled.
 */
export function usePullToRefresh(rootRef: RefObject<HTMLElement | null>, onRefresh: () => Promise<unknown>, enabled = true): PullState {
  const [state, setState] = useState<PullState>({ phase: "idle", distance: 0 });
  const phase = useRef<PullPhase>("idle");
  const refresh = useRef(onRefresh);
  useEffect(() => {
    refresh.current = onRefresh;
  });
  const set = useCallback((next: PullState) => {
    phase.current = next.phase;
    setState(next);
  }, []);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let startY: number | null = null;
    let timer = 0;

    const onStart = (event: TouchEvent) => {
      const touch = event.touches.length === 1;
      const atTop = window.scrollY <= 0 && !scrolledBelowTop(event.target as Element, root);
      startY = mayStartPull({ touch, atTop, enabled, phase: phase.current }) ? event.touches[0].clientY : null;
    };
    const onMove = (event: TouchEvent) => {
      if (startY === null) return;
      const dy = event.touches[0].clientY - startY;
      if (dy <= 0) {
        if (phase.current !== "idle") set({ phase: "idle", distance: 0 });
        return;
      }
      // The page is being pulled, not scrolled: take the gesture so the browser does not reload or chain it.
      if (event.cancelable) event.preventDefault();
      const distance = pullDistance(dy);
      set({ phase: phaseOfPull(distance), distance });
    };
    const onEnd = async () => {
      if (startY === null) return;
      startY = null;
      if (phase.current !== "ready") return set({ phase: "idle", distance: 0 });
      set({ phase: "refreshing", distance: PULL_HOLD });
      const startedAt = performance.now();
      let failed = false;
      try {
        await refresh.current();
      } catch {
        failed = true;
      }
      await new Promise((resolve) => window.setTimeout(resolve, Math.max(0, MIN_REFRESH_MS - (performance.now() - startedAt))));
      set({ phase: failed ? "failed" : "done", distance: PULL_HOLD });
      timer = window.setTimeout(() => set({ phase: "idle", distance: 0 }), DONE_MS);
    };

    root.addEventListener("touchstart", onStart, { passive: true });
    root.addEventListener("touchmove", onMove, { passive: false });
    root.addEventListener("touchend", onEnd);
    root.addEventListener("touchcancel", onEnd);
    return () => {
      window.clearTimeout(timer);
      root.removeEventListener("touchstart", onStart);
      root.removeEventListener("touchmove", onMove);
      root.removeEventListener("touchend", onEnd);
      root.removeEventListener("touchcancel", onEnd);
    };
  }, [rootRef, enabled, set]);

  return state;
}
