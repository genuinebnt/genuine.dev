"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { getToken } from "../lib/auth/session";
import { closePageView, openPageView } from "../lib/analytics";
import { pageProgress } from "../lib/scrollProgress";

/**
 * First-party page-view beacon. Reports each view when it opens (so the owner can
 * see who is reading now) and once when it closes: on hide, unload or the next
 * route, with the read time and the deepest point reached. Admin pages are left
 * out, and so are public pages in a browser signed in as the owner when Settings says so.
 */
export default function Analytics({ skipOwnerVisits = false }: { skipOwnerVisits?: boolean }) {
  const pathname = usePathname();

  useEffect(() => {
    if (pathname.startsWith("/admin")) return;
    // Settings → Analytics: the owner's own reading is not a reader.
    if (skipOwnerVisits && getToken()) return;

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
  }, [pathname, skipOwnerVisits]);

  return null;
}
