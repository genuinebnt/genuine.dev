"use client";

import { useEffect, useRef } from "react";
import { createSmoother, type Smoother } from "../lib/smoothScale";

/**
 * The fill of a horizontal progress bar. It scales on the compositor and eases toward the new
 * value by elapsed time, so it stays smooth at any refresh rate and never changes layout.
 * Style the bar's `<u>` in CSS as before; width is always the full track, scaled by `percent`.
 */
export function SmoothFill({ percent }: { percent: number }) {
  const element = useRef<HTMLElement>(null);
  const smoother = useRef<Smoother | null>(null);
  const latest = Math.min(100, Math.max(0, percent)) / 100;

  useEffect(() => {
    smoother.current = createSmoother((value) => {
      if (!element.current) return;
      element.current.style.transform = `scaleX(${value})`;
      // The bar's end knob follows the same eased value.
      element.current.parentElement?.style.setProperty("--p", String(value));
    });
    return () => smoother.current?.stop();
  }, []);
  useEffect(() => smoother.current?.set(latest), [latest]);

  return <u ref={element} style={{ width: "100%", transformOrigin: "left", transform: "scaleX(0)", willChange: "transform" }} />;
}
