"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { readScrollPositions, rememberScrollPosition, restoreStep } from "../lib/scrollMemory";

const currentUrl = () => window.location.pathname + window.location.search;

/**
 * Returns the reader to where they were when they press Back or Forward. A new visit still
 * starts at the top, and a link to a heading (`#section`) goes to the heading, not the memory.
 */
export default function ScrollMemory() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  // The URL a Back/Forward press landed on; fresh navigations never set it.
  const traversedTo = useRef<string | null>(null);

  useEffect(() => {
    let frame = 0;
    const save = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => rememberScrollPosition(currentUrl(), window.scrollY));
    };
    const onPop = () => {
      traversedTo.current = currentUrl();
    };
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("popstate", onPop);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", save);
      window.removeEventListener("popstate", onPop);
    };
  }, []);

  useEffect(() => {
    const landedOn = traversedTo.current;
    traversedTo.current = null;
    if (landedOn !== currentUrl() || window.location.hash) return;
    const target = readScrollPositions()[currentUrl()] ?? 0;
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
