"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { arriveAt, headingOf } from "../lib/arriveAt";
import { recordVisit } from "../lib/visitTrail";
import { currentPlace, leaveRestoringToUs, letTheBrowserRestore, offsetOf, readScrollPositions, rememberScrollPosition, restoreStep } from "../lib/scrollMemory";

const currentUrl = () => window.location.pathname + window.location.search;

/**
 * Returns the reader to where they were when they press Back or Forward, or reload. A new visit still
 * starts at the top, and a link to a heading (`#section`) goes to the heading, not the memory; Back to it goes to where they had read on to.
 */
export default function ScrollMemory() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => rememberScrollPosition(currentUrl(), currentPlace()));
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
    };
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

  useEffect(() => {
    const cameBack = recordVisit(currentUrl());
    const keepOurs = letTheBrowserRestore(cameBack);
    // A page never scrolled has no position kept: it was at its top, or at the heading its link named.
    const place = readScrollPositions()[currentUrl()] ?? (window.location.hash ? null : { y: 0 });
    if (!cameBack || place === null) {
      const stop = window.location.hash.length > 1 ? arriveAt(headingOf(window.location.hash)) : undefined;
      return () => {
        keepOurs();
        stop?.();
      };
    }
    const started = performance.now();
    let frame = 0;
    const stop = () => cancelAnimationFrame(frame);
    const tick = () => {
      const reachable = document.documentElement.scrollHeight - window.innerHeight;
      const step = restoreStep(offsetOf(place), reachable, performance.now() - started);
      if (step.scrollTo !== null) window.scrollTo({ top: step.scrollTo, behavior: "instant" });
      if (!step.done) frame = requestAnimationFrame(tick);
    };
    tick();
    // A reader who scrolls on while the article is still on its way is not taken back.
    window.addEventListener("wheel", stop, { passive: true, once: true });
    window.addEventListener("touchmove", stop, { passive: true, once: true });
    return () => {
      keepOurs();
      stop();
      window.removeEventListener("wheel", stop);
      window.removeEventListener("touchmove", stop);
    };
  }, [pathname, search]);

  return null;
}
