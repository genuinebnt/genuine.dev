"use client";

import { useEffect } from "react";
import { applyReadingPrefs } from "../lib/siteExtras";

/** Applies the reader's reading preferences, and again whenever they change. */
export default function SiteEnhancements() {
  useEffect(() => {
    applyReadingPrefs();
    const onPrefs = () => applyReadingPrefs();
    window.addEventListener("reading-prefs-updated", onPrefs);
    return () => window.removeEventListener("reading-prefs-updated", onPrefs);
  }, []);

  return null;
}
