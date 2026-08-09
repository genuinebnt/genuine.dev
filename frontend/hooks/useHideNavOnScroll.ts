"use client";

import { useEffect } from "react";

/** Below this width the nav auto-hides while scrolling down (reader-first screens). */
const MOBILE_QUERY = "(max-width: 1024px)";
/** Ignore jitter; only react to deliberate scrolling. */
const DELTA = 6;
/** Never hide the nav while still near the top of the document. */
const REVEAL_ZONE = 64;

/**
 * Hides the sticky nav when scrolling down and reveals it on scroll up — the
 * pattern readers expect on phones/tablets. Panel pages scroll inside
 * `[data-scroll-root]` rather than the window, so the listener binds to whichever
 * element is actually scrolling and re-binds on navigation.
 */
export function useHideNavOnScroll(pathname: string, enabled = true) {
  useEffect(() => {
    const nav = document.querySelector<HTMLElement>(".nav");
    if (!nav) return;
    // Turned off in Admin → Settings → Navbar: the bar then stays pinned everywhere.
    if (!enabled) {
      nav.classList.remove("nav--hidden");
      return;
    }
    // Admin surfaces (content, settings, editor) keep the nav pinned — it's the only
    // way back out, and those panels manage their own scrolling.
    if (pathname.startsWith("/admin")) {
      nav.classList.remove("nav--hidden");
      return;
    }

    const media = window.matchMedia(MOBILE_QUERY);
    const scroller = document.querySelector<HTMLElement>("[data-scroll-root]");
    const target: HTMLElement | Window = scroller ?? window;

    const offset = () => (scroller ? scroller.scrollTop : window.scrollY);

    let last = offset();
    let frame = 0;

    const show = () => nav.classList.remove("nav--hidden");

    const update = () => {
      frame = 0;
      if (!media.matches) {
        show();
        return;
      }
      const current = offset();
      const delta = current - last;
      if (Math.abs(delta) < DELTA) return;
      // Sheet open? keep the nav put so the burger doesn't slide away.
      if (document.body.classList.contains("nav-sheet-open")) return;

      if (current <= REVEAL_ZONE || delta < 0) show();
      else nav.classList.add("nav--hidden");
      last = current;
    };

    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(update);
    };

    target.addEventListener("scroll", onScroll, { passive: true });
    media.addEventListener("change", show);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      target.removeEventListener("scroll", onScroll);
      media.removeEventListener("change", show);
      show();
    };
  }, [pathname, enabled]);
}
