"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { applyReadingPrefs } from "../lib/siteExtras";
import { runLoops, type Loops } from "../lib/loops";
import { installPressEffects } from "../lib/pressEffects";
import { watchPresses } from "../lib/pressMotion";
import { Suspense } from "react";
import ScrollMemory from "./ScrollMemory";
import NavigationMotion from "./motion/NavigationMotion";
import PageLinks from "./motion/PageLinks";
import ScrollReveal from "./motion/ScrollReveal";
import { TooltipLayer } from "./ui/TooltipLayer";

/** Applies the reader's reading preferences (and again whenever they change), installs the press ripple, moves what a press opens and closes, draws tooltips and lets loops rest off screen. */
export default function SiteEnhancements() {
  useEffect(() => {
    applyReadingPrefs();
    const onPrefs = () => applyReadingPrefs();
    window.addEventListener("reading-prefs-updated", onPrefs);
    return () => window.removeEventListener("reading-prefs-updated", onPrefs);
  }, []);

  useEffect(() => installPressEffects(), []);
  useEffect(() => watchPresses(), []);
  const pathname = usePathname();
  const loops = useRef<Loops | null>(null);
  useEffect(() => {
    const running = runLoops();
    loops.current = running;
    return running.stop;
  }, []);
  useEffect(() => loops.current?.look(), [pathname]);

  return (
    <>
      <TooltipLayer />
      <NavigationMotion />
      <PageLinks />
      <ScrollReveal />
      <Suspense fallback={null}>
        <ScrollMemory />
      </Suspense>
    </>
  );
}
