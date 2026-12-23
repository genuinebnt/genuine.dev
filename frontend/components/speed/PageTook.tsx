"use client";

import { useLayoutEffect } from "react";
import { usePathname } from "next/navigation";
import { notePageTook } from "../../lib/speed/recorder";
import type { ServerTime } from "../../lib/speed/timing";

/** Tells the recorder what the server took to make the page it came with. */
export default function PageTook({ server, database }: ServerTime) {
  const pathname = usePathname();
  useLayoutEffect(() => notePageTook(pathname, { server, database }), [pathname, server, database]);
  return null;
}
