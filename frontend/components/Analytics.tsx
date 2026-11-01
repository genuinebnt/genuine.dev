"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { closePageView, openPageView } from "../lib/analytics";
import { pageProgress } from "../lib/scrollProgress";

/**
 * First-party page-view beacon. Reports each view when it opens (so the owner can
 * see who is reading now) and once when it closes: on hide, unload or the next
 * route, with the read time and the deepest point reached. Admin pages are left
 * out; that traffic is only the owner.
 */
export default function Analytics() {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname.startsWith("/admin")) return;

    const startedAt = Date.now();
    const viewId = openPageView(pathname);
    let deepest = 0;
    let closed = false;
    const track = () => {
      deepest = Math.max(deepest, pageProgress());
    };
    const close = () => {
      if (closed) return;
      closed = true;
      track();
      closePageView(viewId, Date.now() - startedAt, deepest);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") close();
    };

    // Capture, because an article can scroll inside its own panel rather than the window.
    document.addEventListener("scroll", track, { capture: true, passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", close);
    return () => {
      close();
      document.removeEventListener("scroll", track, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", close);
    };
  }, [pathname]);

  return null;
}
