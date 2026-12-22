"use client";

import { useEffect } from "react";
import { applyReadingPrefs } from "../lib/siteExtras";
import { installPressEffects } from "../lib/pressEffects";
import { Suspense } from "react";
import ScrollMemory from "./ScrollMemory";
import NavigationMotion from "./motion/NavigationMotion";
import ScrollReveal from "./motion/ScrollReveal";
import { TooltipLayer } from "./ui/TooltipLayer";

/** Applies the reader's reading preferences (and again whenever they change) installs the press ripple and draws tooltips. */
export default function SiteEnhancements() {
  useEffect(() => {
    applyReadingPrefs();
    const onPrefs = () => applyReadingPrefs();
    window.addEventListener("reading-prefs-updated", onPrefs);
    return () => window.removeEventListener("reading-prefs-updated", onPrefs);
  }, []);

  useEffect(() => installPressEffects(), []);

  return (
    <>
      <TooltipLayer />
      <NavigationMotion />
      <ScrollReveal />
      <Suspense fallback={null}>
        <ScrollMemory />
      </Suspense>
    </>
  );
}
