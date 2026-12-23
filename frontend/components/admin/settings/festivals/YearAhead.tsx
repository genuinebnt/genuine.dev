"use client";

import type { CSSProperties } from "react";
import { SCENERY_NAME, isWorld, outfitName, partsOf, worldOnTurn, yearAhead, type Day, type FestivalSettings, type Outfit } from "../../../../lib/festivals";
import { OUTFIT_COLOR, monthName, spanWords } from "./words";

/** Twelve months from the start of this one, with what shows on its days and a mark on today. */
export function YearAhead({ settings, today, picked, onPick }: { settings: FestivalSettings; today: Day | null; picked: Outfit; onPick: (outfit: Outfit) => void }) {
  if (today === null) return <div className="fst-year" />;
  const year = yearAhead(settings, today);
  const month = partsOf(today).month - 1;
  // The worlds that take turns are one part of the year; the page shows the one of today up close.
  const worldToday = worldOnTurn("day", today, { hour: 0, visit: 0 });
  const share = (days: number) => `${(days / year.days) * 100}%`;
  return (
    <div className="fst-year">
      <div className="fst-yb">
        {year.parts.map(({ outfit, span, from, days }) => {
          const taking = outfit === "turns";
          const name = taking ? SCENERY_NAME.turns : outfitName(outfit);
          const words = span ? `${name} · ${spanWords(span)}` : name;
          return (
            <button
              key={from}
              type="button"
              className={(taking ? isWorld(picked) : outfit === picked) ? "on" : ""}
              style={{ left: share(from), width: share(days), "--c": OUTFIT_COLOR[outfit] } as CSSProperties}
              aria-label={words}
              data-tip={words}
              onClick={() => onPick(taking ? worldToday : outfit)}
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
