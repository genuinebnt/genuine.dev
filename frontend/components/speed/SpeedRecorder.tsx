"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { pageOpened } from "../../lib/speed/recorder";

/** Times every opened page for the person who opened it (Analytics → Speed). Last in the page, so everything before it is ready. */
export default function SpeedRecorder() {
  const pathname = usePathname();
  // An ordinary effect waits for the change between two pages to finish moving, long after the page can be seen.
  useLayoutEffect(() => pageOpened(pathname), [pathname]);
  return null;
}
