"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { READ_AHEAD_FRACTION, mayReadAhead, scrolledFraction } from "../../lib/readAhead";

/** Prefetches the pages a reader is likely to open next, once, when they pass most of the article. */
export function ReadAhead({ hrefs }: { hrefs: string[] }) {
  const router = useRouter();
  const key = hrefs.join("\n");

  useEffect(() => {
    const targets = key ? key.split("\n") : [];
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (targets.length === 0 || !mayReadAhead(connection)) return;

    let done = false;
    const check = () => {
      const root = document.documentElement;
      if (done || scrolledFraction(window.scrollY, window.innerHeight, root.scrollHeight) < READ_AHEAD_FRACTION) return;
      done = true;
      window.removeEventListener("scroll", check);
      for (const href of targets) router.prefetch(href);
    };
    window.addEventListener("scroll", check, { passive: true });
    check();
    return () => window.removeEventListener("scroll", check);
  }, [key, router]);

  return null;
}
