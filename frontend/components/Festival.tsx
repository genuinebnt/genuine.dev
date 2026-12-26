"use client";

import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { getNavSummary } from "../lib/api";
import { daysOf, isMoving, isWorld, loadCostume, outfitOn, paceOf, previewedFestival, readerNow, sceneryOf, storyOn, today, type FestivalSettings } from "../lib/festivals";
import { hourAt, isSameHour, plainHour, untilNextStep } from "../lib/festival/hour";
import { festivalMoves, motionIsReduced, motionScale, readMotionPrefs } from "../lib/motion";
import { finishedSeries, isAdminPath, isSeriesPrintPath, type NavSummary } from "../lib/navigation";
import { readSlugs } from "../lib/readHistory";
import type { Dressing, SceneStory } from "../lib/festival/wear";
import { foundOn, markFound } from "../lib/festival/found";
import { keepFestivals } from "../lib/festival/kept";
import { isTitled, sitePageAt } from "../lib/festival/sitePage";
import { oncePageSettled } from "../lib/pageSettled";
import { clockNow, countVisit, onSceneryPick, readSceneryPick } from "../lib/scenery";
import { choicesOf, isOn, layoutOff, placesOff } from "../lib/themeChoices";
import { wearTabIcon } from "../lib/festival/tabIcon";
import { isLightTheme } from "../lib/theme";
import { answerSettings, inThemeFrame, listenToSettings, type FrameMessage } from "../lib/themeFrame";

/** What a drawing is made from. When one of these changes on `html` the page is dressed again. */
const LOOK = ["data-theme", "data-motion", "data-festival-motion", "data-slow-motion", "data-zoom"];

/** Whether Home's own story is where it was: it goes on at midnight. */
const isSameStory = (a: SceneStory, b: SceneStory) => a.found === b.found && JSON.stringify(a.along) === JSON.stringify(b.along);

/** Rules all over the page hang on these two, and each change of one restyles every element: they stay from page to page. */
function undressRoot() {
  delete document.documentElement.dataset.festival;
  delete document.documentElement.dataset.festivalOff;
  delete document.documentElement.dataset.festivalReady;
  wearTabIcon(null);
  document.querySelector<HTMLElement>(".hdr")?.style.removeProperty("--fest-avatar");
}

/**
 * Dresses the site for the festival that is on, by the reader's own calendar, or in the scenery they or the owner picked for
 * the rest of the year. Nothing is loaded or drawn on a plain day. The drawings lie over
 * the page in two layers that take no clicks and are not read out: one behind everything, for Home's scene and what falls through
 * the air, and one that rests on the page's cards.
 */
export default function Festival({ settings: saved }: { settings: FestivalSettings }) {
  const [framed, setFramed] = useState<FrameMessage | null>(null);
  useEffect(() => (inThemeFrame() ? listenToSettings(setFramed) : undefined), []);
  const settings = useMemo(() => (framed ? { ...saved, themes: framed.themes } : saved), [saved, framed]);
  const path = usePathname();
  const back = useRef<HTMLDivElement>(null);
  const front = useRef<HTMLDivElement>(null);

  const [picks, setPicks] = useState(0);
  useEffect(() => onSceneryPick(() => setPicks((count) => count + 1)), []);
  useEffect(() => keepFestivals(settings), [settings]);

  useEffect(() => {
    // The settings say how the theme is set a moment after the page is there.
    if (inThemeFrame() && !framed) return;
    const root = document.documentElement;
    const admin = isAdminPath(path);
    const pick = readSceneryPick();
    // Asked once for each page, so worlds that take turns never change under a reader.
    const outfit = previewedFestival() ?? outfitOn(settings, today(readerNow()), pick, clockNow());
    if (sceneryOf(settings, pick) === "turns" && paceOf(settings, pick) === "visit") countVisit();
    if (!outfit || outfit === "none" || isSeriesPrintPath(path) || (admin && !isOn(settings.themes, outfit, "admin"))) return undressRoot();
    const { own } = choicesOf(settings.themes, outfit);
    const off = placesOff(settings.themes, outfit);
    if (root.dataset.festival !== outfit) root.dataset.festival = outfit;
    const bare = layoutOff(settings.themes, outfit);
    if (bare) root.dataset.festivalOff = bare;
    else delete root.dataset.festivalOff;

    const home = path === "/";
    /** Where a scene or a picture goes with the reader's hour. */
    const hasHours = home || isTitled(sitePageAt(path));
    const days = !isWorld(outfit) && isMoving(outfit) ? daysOf(settings.seasons, outfit) : undefined;
    // Only the space scene goes by whole series, and which posts those have is the server's to say.
    let site: NavSummary | null = null;
    const siteKnown = home && outfit === "space" ? getNavSummary().then((summary) => void (site = summary), () => undefined) : null;
    const readerAt = () => {
      const read = readSlugs();
      const series = site ? finishedSeries(site, read) : [];
      const day = today(readerNow());
      return { along: storyOn(settings, outfit, day), found: foundOn(outfit, day), own, hour: hasHours && !off.has("dusk") ? hourAt(readerNow(), isLightTheme()) : plainHour(isLightTheme()), finished: read.size, series: { finished: series.length, posts: series.reduce((sum, { slugs }) => sum + slugs.length, 0) } };
    };
    let shown: ReturnType<typeof readerAt> | null = null;
    let dressing: Dressing | null = null;
    let gone = false;
    let isDressed = false;
    // Asked for before anything is drawn, so a slow line brings them while the page comes in.
    const drawings = Promise.all([import("../lib/festival/wear"), loadCostume(outfit, sitePageAt(path)), siteKnown]).catch(() => null);
    const dress = async () => {
      const loaded = await drawings;
      if (gone || !back.current || !front.current) return;
      // Without a network a browser has only the themes it has seen, and a page that is laid out for one it cannot draw has gaps.
      if (!loaded) return undressRoot();
      const [{ wear }, costume] = loaded;
      dressing?.stop();
      const reader = readerAt();
      shown = reader;
      const motion = festivalMoves(readMotionPrefs()) && !motionIsReduced() && !framed?.still;
      dressing = wear(costume, { back: back.current, front: front.current }, { light: isLightTheme(), ...reader, off, home: home ? { ...reader, onFound } : null, admin, motion, slowdown: motionScale(), days, atOnce: isDressed || framed !== null });
      wearTabIcon(dressing.icon);
      isDressed = true;
      if (framed) answerSettings({ type: "theme-frame-dressed" });
    };
    const redrawScene = () => {
      const reader = readerAt();
      shown = reader;
      dressing?.redrawScene({ light: isLightTheme(), ...reader });
    };
    const onFound = () => {
      if (markFound(outfit, today(readerNow()))) redrawScene();
    };
    const look = new MutationObserver(() => void dress());
    look.observe(root, { attributes: true, attributeFilter: LOOK });
    const device = matchMedia("(prefers-reduced-motion: reduce)");
    const onDevice = () => void dress();
    device.addEventListener("change", onDevice);
    // The scene goes with the reader's day and with what they have read. A device that slept through the evening, and a post finished in
    // another tab, show when the page is looked at again.
    let timer = 0;
    const followReader = () => {
      window.clearTimeout(timer);
      if (!hasHours) return;
      const reader = readerAt();
      if (shown && home && reader.finished !== shown.finished) void dress();
      else if (shown && !(isSameHour(reader.hour, shown.hour) && isSameStory(reader, shown))) (home ? redrawScene : dress)();
      timer = window.setTimeout(followReader, untilNextStep(new Date()) + 1000);
    };
    // The drawings go up after the page has come in: measuring it for them would hold up the change.
    const callOff = oncePageSettled(() => {
      void dress();
      followReader();
    });
    document.addEventListener("visibilitychange", followReader);
    return () => {
      gone = true;
      callOff();
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", followReader);
      look.disconnect();
      device.removeEventListener("change", onDevice);
      dressing?.stop();
    };
  }, [path, settings, picks, framed]);
  useEffect(() => undressRoot, []);

  return (
    <>
      <div className="fest-back" ref={back} aria-hidden="true" />
      <div className="fest-front" ref={front} aria-hidden="true" />
    </>
  );
}
