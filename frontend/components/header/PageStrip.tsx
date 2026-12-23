"use client";

import { usePathname } from "next/navigation";
import { useRef } from "react";
import { useScrollProgress, useScrollProgressLine } from "../../lib/useReadingPosition";

/**
 * The multicolour strip that fills as the page scrolls (Header board). It lies along the lower edge of the positioned bar
 * it is put in: the site header, or the bar that takes its place on a phone.
 */
export function PageStrip() {
  const pathname = usePathname();
  const progress = useScrollProgress(pathname);
  const strip = useRef<HTMLDivElement>(null);
  useScrollProgressLine(strip, pathname);
  return (
    <div className="hd-prog" ref={strip} role="progressbar" aria-label="Page progress" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
      <span className="hd-prog-fill" />
      <span className="hd-prog-tip">
        <b />
        <i />
      </span>
    </div>
  );
}
