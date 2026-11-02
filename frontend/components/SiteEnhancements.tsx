"use client";

import { useEffect } from "react";
import { applyReadingPrefs } from "../lib/siteExtras";
import { installPressEffects } from "../lib/pressEffects";

/** Applies the reader's reading preferences (and again whenever they change) and installs the press ripple. */
export default function SiteEnhancements() {
  useEffect(() => {
    applyReadingPrefs();
    const onPrefs = () => applyReadingPrefs();
    window.addEventListener("reading-prefs-updated", onPrefs);
    return () => window.removeEventListener("reading-prefs-updated", onPrefs);
  }, []);

  useEffect(() => installPressEffects(), []);

  return null;
}
