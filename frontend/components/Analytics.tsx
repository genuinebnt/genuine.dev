"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { hasSession } from "../lib/auth/session";
import { closePageView, openPageView } from "../lib/analytics";
import { pageProgress, READING_TARGET_ID } from "../lib/scrollProgress";
import { mapArticle, RereadTracker } from "../lib/rereads";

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
    if (skipOwnerVisits && hasSession()) return;

    const startedAt = Date.now();
    const viewId = openPageView(pathname);
    let deepest = 0;
    let closed = false;
    const rereads = new RereadTracker();
    let article = { sectionOf: (_paragraph: number): string | null => null };
    const track = () => {
      deepest = Math.max(deepest, pageProgress());
    };
    const close = () => {
      if (closed) return;
      closed = true;
      track();
      const paragraph = rereads.mostReread();
      closePageView(viewId, Date.now() - startedAt, deepest, paragraph ? { paragraph, section: article.sectionOf(paragraph) } : null);
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") close();
    };

    // The reader's attention is the middle of the screen: a paragraph reached when it crosses that band.
    let observer: IntersectionObserver | null = null;
    const watchArticle = () => {
      const root = document.getElementById(READING_TARGET_ID);
      if (!root || observer) return;
      const mapped = mapArticle(root);
      if (mapped.paragraphs.length === 0) return;
      article = mapped;
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) rereads.reach(mapped.paragraphs.indexOf(entry.target) + 1);
          }
        },
        { rootMargin: "-40% 0px -40% 0px" },
      );
      mapped.paragraphs.forEach((paragraph) => observer?.observe(paragraph));
    };
    watchArticle();
    // An article that renders after the route changed is found a moment later.
    const retry = observer ? 0 : window.setTimeout(watchArticle, 1200);

    // Capture, because an article can scroll inside its own panel rather than the window.
    document.addEventListener("scroll", track, { capture: true, passive: true });
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("pagehide", close);
    return () => {
      close();
      window.clearTimeout(retry);
      (observer as IntersectionObserver | null)?.disconnect();
      document.removeEventListener("scroll", track, { capture: true });
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", close);
    };
  }, [pathname, skipOwnerVisits]);

  return null;
}
