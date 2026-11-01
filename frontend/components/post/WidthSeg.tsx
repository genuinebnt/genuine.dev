"use client";

import { writeReadingPrefs, type ReadingPrefs } from "../../lib/siteExtras";
import { useReadingPrefs } from "./useReadingPrefs";

export const WIDTH_LABELS: { id: ReadingPrefs["proseWidth"]; label: string; short: string }[] = [
  { id: "narrow", label: "Narrow", short: "Narrow" },
  { id: "standard", label: "Standard", short: "Std" },
  { id: "wide", label: "Wide", short: "Wide" },
];

/** The reading-width switch in the article head; the same setting as the pill's Width row. */
export function WidthSeg() {
  const { proseWidth } = useReadingPrefs();
  return (
    <span className="k-seg mono" role="group" aria-label="Reading width">
      {WIDTH_LABELS.map((w) => (
        <button
          key={w.id}
          type="button"
          className={proseWidth === w.id ? "on" : ""}
          aria-pressed={proseWidth === w.id}
          onClick={() => writeReadingPrefs({ proseWidth: w.id })}
        >
          {w.label}
        </button>
      ))}
    </span>
  );
}
