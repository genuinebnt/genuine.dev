"use client";

import { useEffect } from "react";

/** Brings `#id` into view once it is on the page: a panel that loads later than the link that names it misses the browser's own jump. */
export function useScrollToHash(id: string, ready: boolean) {
  useEffect(() => {
    if (ready && window.location.hash === `#${id}`) {
      void document.getElementById(id)?.scrollIntoView({ block: "start" });
    }
  }, [id, ready]);
}
