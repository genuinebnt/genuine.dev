"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { arriveAt, headingOf, HOLD_MS, READER_MOVES } from "../lib/arriveAt";
import { recordVisit } from "../lib/visitTrail";
import { currentPlace, leaveRestoringToUs, letTheBrowserRestore, offsetOf, readScrollPositions, rememberScrollPosition, restoreStep, type Place } from "../lib/scrollMemory";
import { whenStill } from "../lib/whenStill";

const currentUrl = () => window.location.pathname + window.location.search;
const scrolled = whenStill(({ url, place }: { url: string; place: Place }) => rememberScrollPosition(url, place));

/**
 * Returns the reader to where they were when they press Back or Forward, or reload. A new visit still
 * starts at the top, and a link to a heading (`#section`) goes to the heading, not the memory; Back to it goes to where they had read on to.
 */
export default function ScrollMemory() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    // The event comes before anything has changed in the frame, so the place costs no layout. Its address is the one at that moment.
    const save = () => {
      // The skeleton of the next page stands here already, under the address of this one.
      if (document.querySelector("#main > [aria-busy]")) return;
      scrolled.later({ url: currentUrl(), place: currentPlace() });
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, []);

  useEffect(() => {
    // The article streams in after the page has loaded, so on a reload the browser looks for its offset too early.
    const onShow = (event: PageTransitionEvent) => {
      if (event.persisted) letTheBrowserRestore(false);
    };
    window.addEventListener("pagehide", leaveRestoringToUs);
    window.addEventListener("pageshow", onShow);
    return () => {
      window.removeEventListener("pagehide", leaveRestoringToUs);
      window.removeEventListener("pageshow", onShow);
    };
  }, []);

  // A link to a heading of the page that is open. Back and Forward between two headings keep the browser's own place.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest<HTMLAnchorElement>("a[href^='#']") : null;
      if (link && link.hash.length > 1 && !event.defaultPrevented) arriveAt(headingOf(link.hash));
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  const shown = useRef<string | null>(null);
  useEffect(() => {
    scrolled.now();
    const before = shown.current;
    shown.current = pathname;
    const cameBack = recordVisit(currentUrl());
    const keepOurs = letTheBrowserRestore(cameBack);
    const heading = window.location.hash.length > 1 ? headingOf(window.location.hash) : null;
    if (!cameBack && !heading && pathname !== before) {
      // The router leaves the page where it is when the top of the new one is in view, even if that is halfway under the header.
      if (before !== null) window.scrollTo({ top: 0, behavior: "instant" });
      // Scrolling is what keeps a place, so without this a visit that stays at the top would leave the one of the visit before it.
      rememberScrollPosition(currentUrl(), currentPlace());
    }
    const place = cameBack ? (readScrollPositions()[currentUrl()] ?? (heading ? null : { y: 0 })) : null;
    if (!place) {
      const stop = heading ? arriveAt(heading) : undefined;
      return () => {
        keepOurs();
        stop?.();
      };
    }
    // Someone who scrolled a slow page before this ran is reading it already.
    if (before === null && window.scrollY > 0) return keepOurs;
    const started = performance.now();
    const { hash } = window.location;
    let heldUntil = Infinity;
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);
    const tick = () => {
      if (window.location.hash !== hash || performance.now() > heldUntil) return;
      const reachable = document.documentElement.scrollHeight - window.innerHeight;
      const step = restoreStep(offsetOf(place), reachable, performance.now() - started);
      if (step.scrollTo !== null && Math.abs(step.scrollTo - window.scrollY) > 1) window.scrollTo({ top: step.scrollTo, behavior: "instant" });
      // What is above the place still changes its height for a moment: players, code projects and charts start only now.
      if (step.done) heldUntil = Math.min(heldUntil, performance.now() + HOLD_MS);
      frame = requestAnimationFrame(tick);
    };
    tick();
    for (const moves of READER_MOVES) window.addEventListener(moves, stop, { passive: true, once: true });
    return () => {
      keepOurs();
      stop();
      for (const moves of READER_MOVES) window.removeEventListener(moves, stop);
    };
  }, [pathname, search]);

  return null;
}
