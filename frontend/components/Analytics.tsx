"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { sendPageView } from "../lib/analytics";

/**
 * First-party page-view beacon. Times each view and flushes it (with read time)
 * when the page is hidden or the route changes — once per view. Admin pages are
 * excluded (that traffic is just the owner).
 */
export default function Analytics() {
  const pathname = usePathname();
  const startRef = useRef(0);

  useEffect(() => {
    if (pathname.startsWith("/admin")) return;

    startRef.current = Date.now();
    let sent = false;
    const flush = () => {
      if (sent) return;
      sent = true;
      sendPageView({ path: pathname, readMs: Date.now() - startRef.current });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") flush();
    };

    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", flush);
    return () => {
      flush(); // route change: close out this view before the next begins
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", flush);
    };
  }, [pathname]);

  return null;
}
