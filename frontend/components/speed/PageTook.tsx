"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { notePageTook } from "../../lib/speed/recorder";
import type { ServerTime } from "../../lib/speed/timing";

/** Tells the recorder when the server made the page it came with, and what that took. */
export default function PageTook({ at, server, database }: ServerTime & { at: number }) {
  const pathname = usePathname();
  useLayoutEffect(() => notePageTook(pathname, at, { server, database }), [pathname, at, server, database]);
  return null;
}
