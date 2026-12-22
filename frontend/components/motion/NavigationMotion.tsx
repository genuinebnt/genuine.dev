"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { LOADING_LINE_DELAY_MS, leadsToHeadline, navigatesInPlace, setPendingHeadline } from "../../lib/navMotion";
import { motionIsReduced } from "../../lib/motion";

/** The element of a link, or of the heading around it, that names what it opens. */
const TITLE = "[data-vt-title], h1, h2, h3, h4, h5, h6";

/** Gives the clicked title the headline's transition name, taking it off the page's own headline first: a name may be used once. */
function carryTitle(link: HTMLAnchorElement): string | null {
  const title = link.querySelector<HTMLElement>(TITLE) ?? link.closest<HTMLElement>(TITLE);
  if (!title) return null;
  document.querySelectorAll<HTMLElement>(".vt-headline, [data-vt-source]").forEach((element) => {
    element.style.viewTransitionName = "none";
  });
  title.dataset.vtSource = "";
  title.style.viewTransitionName = "vt-title";
  // An inline title that wraps is several boxes, and a transition can carry only one.
  if (getComputedStyle(title).display === "inline") title.style.display = "inline-block";
  return title.textContent?.trim() || null;
}

/**
 * Listens for clicks on links: the clicked title is set up to glide into the next page's headline (M68),
 * and a page that is slow to arrive gets a thin line along the top (M163).
 */
export default function NavigationMotion() {
  const pathname = usePathname();
  const [line, setLine] = useState<"off" | "loading" | "done">("off");
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.<HTMLAnchorElement>("a[href]");
      if (!link) return;
      const to = { href: link.href, target: link.target, download: link.hasAttribute("download") };
      if (!navigatesInPlace(event, to, window.location)) return;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setLine("loading"), LOADING_LINE_DELAY_MS);
      const path = new URL(link.href).pathname;
      const title = !motionIsReduced() && leadsToHeadline(path) ? carryTitle(link) : null;
      setPendingHeadline(title ? { path, title, series: link.dataset.vtSeries ?? null } : null);
    };
    // Capture: the clicked element must be named before the link's own handler starts the navigation.
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    window.clearTimeout(timer.current);
    setLine((current) => (current === "loading" ? "done" : "off"));
  }, [pathname]);

  if (line === "off") return null;
  return <div className={`nav-line ${line}`} role="presentation" onAnimationEnd={() => line === "done" && setLine("off")} />;
}
