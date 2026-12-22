"use client";

import { useEffect, useState } from "react";

/** The current time, re-read every `intervalMs`, so a line like "Saved 4 s ago" stays true. For a live timer use `useNow`. */
export function useNowEvery(intervalMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}
