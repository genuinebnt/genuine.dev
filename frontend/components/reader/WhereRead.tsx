"use client";

import type { ReactNode } from "react";
import { useReadingBar } from "../../lib/phone";

/** What stands in one place on a phone and in another on a larger screen, so only one of the two is ever on the page. */
export function WhereRead({ on, children }: { on: "phone" | "larger"; children: ReactNode }) {
  return useReadingBar() === (on === "phone") ? children : null;
}
