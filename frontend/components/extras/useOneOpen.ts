"use client";

import { useState } from "react";
import { holdInPlace } from "../../lib/holdInPlace";
import { DURATION_MS } from "../../lib/motionTokens";

/** A list with at most one row open. Pressing the open row closes it; `row` stays put while the others move. */
export function useOneOpen(initial: string | null) {
  const [open, setOpen] = useState(initial);
  const toggle = (key: string, row: Element) => {
    holdInPlace(row, DURATION_MS.slow);
    setOpen((current) => (current === key ? null : key));
  };
  return { open, setOpen, toggle };
}
