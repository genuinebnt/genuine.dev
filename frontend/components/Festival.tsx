"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { festivalOn, loadCostume, previewedFestival, today, type FestivalSettings } from "../lib/festivals";
import { festivalMoves, motionIsReduced, motionScale, readMotionPrefs } from "../lib/motion";
import { isAdminPath, isSeriesPrintPath } from "../lib/navigation";
import { isLightTheme } from "../lib/theme";

/** What a drawing is made from. When one of these changes on `html` the page is dressed again. */
const LOOK = ["data-theme", "data-motion", "data-festival-motion", "data-slow-motion", "data-zoom"];

/**
 * Dresses the public site for the festival that is on, by the reader's own calendar. Nothing is loaded or drawn on any
 * other day. The drawings lie over the page in two layers that take no clicks and are not read out: one behind
 * everything, for Home's scene and what falls through the air, and one that rests on the page's cards.
 */
export default function Festival({ settings }: { settings: FestivalSettings }) {
  const path = usePathname();
  const back = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    const festival = previewedFestival() ?? festivalOn(settings, today());
    if (!festival || festival === "none" || isAdminPath(path) || isSeriesPrintPath(path)) {
      delete root.dataset.festival;
      return;
    }
    root.dataset.festival = festival;

    let stop = () => {};
    let gone = false;
    const dress = async () => {
      const [{ wear }, costume] = await Promise.all([import("../lib/festival/wear"), loadCostume(festival)]);
      if (gone || !back.current || !front.current) return;
      stop();
      const moving = festivalMoves(readMotionPrefs()) && !motionIsReduced();
      stop = wear(costume, { back: back.current, front: front.current }, { light: isLightTheme(), home: path === "/", moving, slowdown: motionScale() }).stop;
    };
    void dress();
    const look = new MutationObserver(() => void dress());
    look.observe(root, { attributes: true, attributeFilter: LOOK });
    const device = matchMedia("(prefers-reduced-motion: reduce)");
    const onDevice = () => void dress();
    device.addEventListener("change", onDevice);
    return () => {
      gone = true;
      look.disconnect();
      device.removeEventListener("change", onDevice);
      stop();
      delete root.dataset.festival;
    };
  }, [path, settings]);

  return (
    <>
      <div className="fest-back" ref={back} aria-hidden="true" />
      <div className="fest-front" ref={front} aria-hidden="true" />
    </>
  );
}
