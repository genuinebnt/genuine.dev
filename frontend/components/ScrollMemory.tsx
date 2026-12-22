"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { recordVisit } from "../lib/visitTrail";
import { readScrollPositions, rememberScrollPosition, restoreStep } from "../lib/scrollMemory";

const currentUrl = () => window.location.pathname + window.location.search;

/**
 * Returns the reader to where they were when they press Back or Forward. A new visit still
 * starts at the top, and a link to a heading (`#section`) goes to the heading, not the memory; Back to it goes to where they had read on to.
 */
export default function ScrollMemory() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => rememberScrollPosition(currentUrl(), window.scrollY));
    };
    window.addEventListener("scroll", save, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
    };
  }, []);

  useEffect(() => {
    const cameBack = recordVisit(currentUrl());
    // A page never scrolled has no position kept: it was at its top, or at the heading its link named.
    const target = readScrollPositions()[currentUrl()] ?? (window.location.hash ? null : 0);
    if (!cameBack || target === null) return;
    const started = performance.now();
    let frame = 0;
    const tick = () => {
      const reachable = document.documentElement.scrollHeight - window.innerHeight;
      const step = restoreStep(target, reachable, performance.now() - started);
      if (step.scrollTo !== null) window.scrollTo({ top: step.scrollTo, behavior: "instant" });
      if (!step.done) frame = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(frame);
  }, [pathname, search]);

  return null;
}
