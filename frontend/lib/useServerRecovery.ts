"use client";

import { useEffect } from "react";
import { probeServer } from "./connection";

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
      if ((await probeServer()) && !stopped) window.location.reload();
    }, RECOVERY_POLL_MS);
    return () => {
      stopped = true;
      window.clearInterval(timer);
    };
  }, [active]);
}
