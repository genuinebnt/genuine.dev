"use client";

import type { CSSProperties } from "react";
import { FESTIVAL_NAME, partsOf, yearAhead, type Day, type Festival, type FestivalSettings } from "../../../../lib/festivals";
import { FESTIVAL_COLOR, monthName, spanWords } from "./words";

/** Twelve months from the start of this one, with the days each festival shows and a mark on today. */
export function YearAhead({ settings, today, picked, onPick }: { settings: FestivalSettings; today: Day | null; picked: Festival; onPick: (festival: Festival) => void }) {
  if (today === null) return <div className="fst-year" />;
  const year = yearAhead(settings, today);
  const month = partsOf(today).month - 1;
  const share = (days: number) => `${(days / year.days) * 100}%`;
  return (
    <div className="fst-year">
      <div className="fst-yb">
        {year.parts.map(({ festival, span, from, days }) => (
          <button
            key={from}
            type="button"
            className={festival === picked ? "on" : ""}
            style={{ left: share(from), width: share(days), "--c": FESTIVAL_COLOR[festival] } as CSSProperties}
            aria-label={`${FESTIVAL_NAME[festival]}, ${spanWords(span)}`}
            data-tip={`${FESTIVAL_NAME[festival]} · ${spanWords(span)}`}
            onClick={() => onPick(festival)}
          />
        ))}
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
