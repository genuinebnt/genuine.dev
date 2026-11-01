"use client";

import { useEffect, useState } from "react";
import { DEFAULT_READING_PREFS, readReadingPrefs, type ReadingPrefs } from "../../lib/siteExtras";

/** The reader's Aa settings, kept in step with every control that changes them. */
export function useReadingPrefs(): ReadingPrefs {
  const [prefs, setPrefs] = useState<ReadingPrefs>(DEFAULT_READING_PREFS);
  useEffect(() => {
    const sync = () => setPrefs(readReadingPrefs());
    sync();
    window.addEventListener("reading-prefs-updated", sync);
    return () => window.removeEventListener("reading-prefs-updated", sync);
  }, []);
  return prefs;
}
