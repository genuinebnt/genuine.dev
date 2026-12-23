"use client";

import type { CSSProperties } from "react";
import { outfitName, partsOf, yearAhead, type Day, type FestivalSettings, type Outfit } from "../../../../lib/festivals";
import { OUTFIT_COLOR, monthName, spanWords } from "./words";

/** Twelve months from the start of this one, with what shows on its days and a mark on today. */
export function YearAhead({ settings, today, picked, onPick }: { settings: FestivalSettings; today: Day | null; picked: Outfit; onPick: (outfit: Outfit) => void }) {
  if (today === null) return <div className="fst-year" />;
  const year = yearAhead(settings, today);
  const month = partsOf(today).month - 1;
  const share = (days: number) => `${(days / year.days) * 100}%`;
  return (
    <div className="fst-year">
      <div className="fst-yb">
        {year.parts.map(({ outfit, span, from, days }) => {
          const words = span ? `${outfitName(outfit)} · ${spanWords(span)}` : outfitName(outfit);
          return (
          <button
            key={from}
            type="button"
            className={outfit === picked ? "on" : ""}
            style={{ left: share(from), width: share(days), "--c": OUTFIT_COLOR[outfit] } as CSSProperties}
            aria-label={words}
            data-tip={words}
            onClick={() => onPick(outfit)}
          />
          );
        })}
        <i style={{ left: share(today - year.first) }} aria-hidden="true" />
      </div>
      <div className="fst-ym" aria-hidden="true">
        {Array.from({ length: 12 }, (_, i) => (
          <span key={i} style={{ left: `${(i / 12) * 100}%` }}>
            {monthName(month + i)}
          </span>
        ))}
      </div>
    </div>
  );
}
