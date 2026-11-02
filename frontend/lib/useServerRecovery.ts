"use client";

import { useEffect } from "react";

/** Seconds between checks while the server is away. */
export const RECOVERY_POLL_MS = 5000;

/**
 * While `active`, asks the API's liveness route until it answers, then reloads the page so the
 * visitor lands on the version that just deployed (every master merge restarts the stack).
 * Ported from anneal's updating screen; the page itself stays as the States board draws it.
 */
export function useServerRecovery(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let stopped = false;
    const timer = window.setInterval(async () => {
      try {
        const response = await fetch("/healthz", { cache: "no-store" });
        if (response.ok && !stopped) window.location.reload();
      } catch {
        // Still unreachable; the next tick asks again.
      }
    }, RECOVERY_POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [active]);
}
