"use client";

import { useEffect, useState } from "react";
import type { RunView } from "../lib/agent/reducer";
import { silentSeconds } from "../lib/agent/stall";
import { useNow } from "./useNow";

/** When `value` last became a different one. */
export function useSince(value: unknown): number {
  const [since, setSince] = useState(() => Date.now());
  useEffect(() => setSince(Date.now()), [value]);
  return since;
}

/**
 * How long the run has said nothing, in seconds, once that is long enough to call it stalled; null otherwise. Every frame the
 * server sends, and every sign that it is still there, makes a new view, so a new view is a signal.
 */
export function useSilence(view: RunView): number | null {
  const streaming = view.status === "streaming";
  const now = useNow(streaming);
  const lastSignalAt = useSince(view);
  return streaming ? silentSeconds(view, lastSignalAt, now) : null;
}
