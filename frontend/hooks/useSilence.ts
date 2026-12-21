"use client";

import { useEffect, useState } from "react";
import type { RunView } from "../lib/agent/reducer";
import { silentSeconds } from "../lib/agent/stall";
import { useNow } from "./useNow";

/**
 * How long the run has said nothing, in seconds, once that is long enough to call it stalled; null otherwise. Every frame the
 * server sends makes a new view, so a new view is a signal.
 */
export function useSilence(view: RunView): number | null {
  const streaming = view.status === "streaming";
  const now = useNow(streaming);
  const [lastSignalAt, setLastSignalAt] = useState(() => Date.now());
  useEffect(() => setLastSignalAt(Date.now()), [view]);
  return streaming ? silentSeconds(view, lastSignalAt, now) : null;
}
