"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, type RefObject } from "react";
import { driveLine, type LineDriver } from "../../lib/progressLine";
import { useScrollProgress, useScrollProgressLine } from "../../lib/useReadingPosition";
import { FestivalLayer } from "../FestivalLayer";

type Place = {
  /** Where the line lies: along the lower edge of the bar it is in, or among that box's own rows (the default). */
  edge?: boolean;
  /** What a screen reader calls it. Left out where the figure stands in words beside the line. */
  label?: string;
  className?: string;
};

/**
 * The site's one progress line: how far someone is through what they are reading or hearing. Its colours flow, its tip glows, and a theme
 * dresses it wherever it is used (`strip` in `lib/festival/page.ts`): the layer for that is part of it, so a place needs nothing
 * more than the line. How much of something is done, on a card or in a table, is a `Meter`.
 */
function Line({ line, percent, edge, label, className }: Place & { line: RefObject<HTMLDivElement | null>; percent?: number }) {
  const said = label ? { role: "progressbar", "aria-label": label, "aria-valuenow": percent, "aria-valuemin": 0, "aria-valuemax": 100 } : { "aria-hidden": true };
  return (
    <div ref={line} className={["k-line", edge && "edge", className].filter(Boolean).join(" ")} {...said}>
      <FestivalLayer behind />
      <span className="k-line-fill" />
      <span className="k-line-tip">
        <b />
        <i />
      </span>
    </div>
  );
}

/** The line that goes along with the page. `held` keeps it exactly under a finger that drags it. */
export function PageLine({ held, ...place }: Place & { held?: boolean }) {
  const pathname = usePathname();
  const line = useRef<HTMLDivElement>(null);
  useScrollProgressLine(line, pathname, held);
  return place.label ? <SaidLine {...place} line={line} page={pathname} /> : <Line {...place} line={line} />;
}
/** Only a line that is read out renders again as the page moves. */
function SaidLine({ page, ...line }: Place & { line: RefObject<HTMLDivElement | null>; page: string }) {
  return <Line {...line} percent={useScrollProgress(page)} />;
}

/** The same line for a figure of its own, 0–100. */
export function ProgressLine({ percent, ...place }: Place & { percent: number }) {
  const line = useRef<HTMLDivElement>(null);
  const driver = useRef<LineDriver | null>(null);
  useEffect(() => {
    driver.current = line.current && driveLine(line.current);
    return () => driver.current?.stop();
  }, []);
  useEffect(() => driver.current?.show(percent), [percent]);
  return <Line {...place} line={line} percent={Math.round(percent)} />;
}
