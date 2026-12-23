"use client";

import type { CSSProperties } from "react";
import { FESTIVAL_NAME, dayOfYear, yearAhead, type Festival, type FestivalSettings } from "../../../../lib/festivals";
import { FESTIVAL_COLOR, monthName, seasonWords } from "./words";

const DAYS = 366;

/** Twelve months from the start of this one, with the days each festival shows and a mark on today. */
export function YearAhead({ settings, today, picked, onPick }: { settings: FestivalSettings; today: string | null; picked: Festival; onPick: (festival: Festival) => void }) {
  if (!today) return <div className="fst-year" />;
  const month = Number(today.slice(0, 2)) - 1;
  const first = dayOfYear(`${today.slice(0, 2)}-01`);
  const share = (days: number) => `${(days / DAYS) * 100}%`;
  return (
    <div className="fst-year">
      <div className="fst-yb">
        {yearAhead(settings, today).map(({ festival, from, days }) => (
          <button
            key={from}
            type="button"
            className={festival === picked ? "on" : ""}
            style={{ left: share(from), width: share(days), "--c": FESTIVAL_COLOR[festival] } as CSSProperties}
            aria-label={`${FESTIVAL_NAME[festival]}, ${seasonWords(settings.seasons[festival])}`}
            data-tip={`${FESTIVAL_NAME[festival]} · ${seasonWords(settings.seasons[festival])}`}
            onClick={() => onPick(festival)}
          />
        ))}
        <i style={{ left: share(dayOfYear(today) - first) }} aria-hidden="true" />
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
