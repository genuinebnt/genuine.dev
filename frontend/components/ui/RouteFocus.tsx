"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * After a client-side navigation, moves keyboard focus to the new page's `<main>` so the next Tab
 * starts at its content rather than wherever the old page's link was. The first render is
 * skipped (the browser already starts at the top), as is anything that leaves the path unchanged.
 */
export default function RouteFocus() {
  const path = usePathname();
  const previous = useRef(path);

  useEffect(() => {
    if (previous.current === path) return;
    previous.current = path;
    const main = document.getElementById("main");
    if (!main) return;
    main.tabIndex = -1;
    main.focus({ preventScroll: true });
  }, [path]);

  return null;
}
