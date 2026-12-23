"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useReadHistory } from "../../lib/readHistory";
import { pipState } from "../../lib/readPips";
import type { SeriesRecord } from "../../lib/series";
import { matchesFilter, railGroups, seriesTags } from "../../lib/seriesView";
import ReadPips from "../ui/ReadPips";
import { Typeahead } from "../ui/Typeahead";
import { FestivalLayer } from "../FestivalLayer";

/** The left rail: every series, grouped by whether it is still being written, with this reader's progress through each. */
export function SeriesRail({
  list,
  currentSlug,
}: {
  list: SeriesRecord[];
  currentSlug: string | undefined;
}) {
  const [query, setQuery] = useState("");
  const history = useReadHistory();
  const suggestions = useMemo(() => list.map((s) => ({ value: s.name, keywords: seriesTags(s) })), [list]);
  const groups = railGroups(list.filter((s) => matchesFilter(s, query)));
  let index = 0;

  return (
    <aside className="ly-lp rail" data-panel="left" aria-label="All series">
      <div className="rail-head">
        <div className="rail-h">Series</div>
        <Typeahead
          className="rail-in"
          placeholder="Filter series…"
          aria-label="Filter series"
          value={query}
          onChange={setQuery}
          items={suggestions}
          recentScope="series"
        />
      </div>
      <div className="rail-list">
        {groups.map((group) => (
          <div className="rail-g" key={group.label}>
            <div className="rail-gh">
              <span>{group.label}</span>
              <span>{group.series.length}</span>
            </div>
            {group.series.map((series) => {
              const states = series.parts.map((part) => pipState(history[part.slug]?.percent ?? 0));
              const style = { "--c": "var(--vio)", "--i": index++ } as React.CSSProperties;
              return (
                <Link
                  key={series.slug}
                  href={`/series/${series.slug}`}
                  className={`rail-row${series.slug === currentSlug ? " on" : ""}`}
                  aria-current={series.slug === currentSlug ? "page" : undefined}
                  style={style}
                >
                  <span className="rail-top">
                    <span className="rail-t">{series.name}</span>
                    <span className="rail-m">{series.parts.length}</span>
                  </span>
                  {series.description && <span className="rail-why">{series.description}</span>}
                  <ReadPips states={states} />
                </Link>
              );
            })}
          </div>
        ))}
        {groups.length === 0 && <p className="rail-why">No series match “{query.trim()}”.</p>}
        <FestivalLayer />
      </div>
    </aside>
  );
}
