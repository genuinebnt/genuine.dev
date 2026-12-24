"use client";

import { usePathname, useSearchParams, useSelectedLayoutSegments } from "next/navigation";
import { useEffect, useRef } from "react";
import { arriveAt, headingOf } from "../lib/arriveAt";
import { takeResume } from "../lib/resumeReading";
import { readableSlug } from "../lib/navigation";
import { recordVisit } from "../lib/visitTrail";
import { currentPlace, holdPlace, leaveRestoringToUs, letTheBrowserRestore, readScrollPositions, rememberScrollPosition, type Place } from "../lib/scrollMemory";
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

  // The page itself, which an address written by it does not change: the tabs of a phone's page keep a place each (`PhonePages`).
  const page = useSelectedLayoutSegments().join("/");
  const shown = useRef<string | null>(null);
  useEffect(() => {
    scrolled.now();
    const before = shown.current;
    shown.current = page;
    const cameBack = recordVisit(currentUrl());
    const keepOurs = letTheBrowserRestore(cameBack);
    const heading = window.location.hash.length > 1 ? headingOf(window.location.hash) : null;
    if (!cameBack && !heading && page !== before) {
      // The router leaves the page where it is when the top of the new one is in view, even if that is halfway under the header.
      if (before !== null) window.scrollTo({ top: 0, behavior: "instant" });
      // Scrolling is what keeps a place, so without this a visit that stays at the top would leave the one of the visit before it.
      rememberScrollPosition(currentUrl(), currentPlace());
    }
    const place = cameBack ? (readScrollPositions()[currentUrl()] ?? (heading ? null : { y: 0 })) : takeResume(readableSlug(pathname));
    if (!place) {
      const stop = heading ? arriveAt(heading) : undefined;
      return () => {
        keepOurs();
        stop?.();
      };
    }
    // Someone who scrolled a slow page before this ran is reading it already.
    if (before === null && window.scrollY > 0) return keepOurs;
    const stop = holdPlace(place);
    return () => {
      keepOurs();
      stop();
    };
  }, [page, pathname, search]);

  return null;
}
