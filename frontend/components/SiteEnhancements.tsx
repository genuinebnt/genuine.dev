"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { applyReadingPrefs } from "../lib/siteExtras";
import { runLoops, type Loops } from "../lib/loops";
import { applyTheme } from "../lib/theme";
import { markUnreadPictures } from "../lib/unreadPictures";
import { helloConsole } from "../lib/consoleHello";
import { installPressEffects } from "../lib/pressEffects";
import { watchPresses } from "../lib/pressMotion";
import { Suspense } from "react";
import ScrollMemory from "./ScrollMemory";
import NavigationMotion from "./motion/NavigationMotion";
import PageLinks from "./motion/PageLinks";
import ScrollReveal from "./motion/ScrollReveal";
import { InvalidField } from "./ui/InvalidField";
import { TooltipLayer } from "./ui/TooltipLayer";

/** Applies the reader's reading preferences (and again whenever they change), installs the press ripple, moves what a press opens and closes, draws tooltips, marks pictures that cannot be loaded, lets loops rest off screen and says hello in the console. */
export default function SiteEnhancements({ brand }: { brand: string }) {
  useEffect(() => {
    // Where the server's page and the browser's differ, React draws the page again without what the boot script wrote on it.
    if (!document.documentElement.dataset.theme) applyTheme();
    applyReadingPrefs();
    const onPrefs = () => applyReadingPrefs();
    window.addEventListener("reading-prefs-updated", onPrefs);
    return () => window.removeEventListener("reading-prefs-updated", onPrefs);
  }, []);

  useEffect(() => installPressEffects(), []);
  useEffect(() => watchPresses(), []);
  useEffect(() => markUnreadPictures(document), []);
  useEffect(() => helloConsole(brand), [brand]);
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
      <InvalidField />
      <NavigationMotion />
      <PageLinks />
      <ScrollReveal />
      <Suspense fallback={null}>
        <ScrollMemory />
      </Suspense>
    </>
  );
}
