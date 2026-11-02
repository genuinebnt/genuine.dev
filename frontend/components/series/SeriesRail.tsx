"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useReadHistory } from "../../lib/readHistory";
import { seriesTopic, type SeriesRecord } from "../../lib/series";
import { matchesFilter, railGroups, seriesReading, seriesTags } from "../../lib/seriesView";
import { Typeahead } from "../ui/Typeahead";
import { labelFor, type TopicLabel } from "./topicLabel";

/** The left rail: every series, grouped by whether it is still being written, with this reader's progress through each. */
export function SeriesRail({
  list,
  currentSlug,
  topics,
}: {
  list: SeriesRecord[];
  currentSlug: string | undefined;
  topics: Record<string, TopicLabel>;
}) {
  const [query, setQuery] = useState("");
  const history = useReadHistory();
  const suggestions = useMemo(() => list.map((s) => ({ value: s.name, keywords: seriesTags(s) })), [list]);
  const groups = railGroups(list.filter((s) => matchesFilter(s, query)));
  let index = 0;

  return (
    <aside className="ly-lp rail" aria-label="All series">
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
              const reading = seriesReading(series, (slug) => history[slug]?.percent ?? 0);
              const total = series.parts.length;
              const topicKey = seriesTopic(series);
              const topic = labelFor(topics, topicKey);
              const kind = series.status === "in_progress" ? " · in progress" : reading.stage === "finished" ? " · read" : "";
              const style = {
                "--c": "var(--vio)",
                "--w": `${total ? Math.round((reading.readCount / total) * 100) : 0}%`,
                "--i": index++,
              } as React.CSSProperties;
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
                    <span className="rail-m">
                      {reading.readCount}/{total}
                    </span>
                  </span>
                  <span className="rail-bar">
                    <u />
                  </span>
                  <span className="rail-why">{series.description}</span>
                  <span className="rail-tags">
                    {topicKey && (
                      <span className="rail-tp" style={{ "--c": topic.color } as React.CSSProperties}>
                        {topic.label}
                      </span>
                    )}
                    <span className="rail-k">
                      {reading.totalMinutes} min{kind}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        ))}
        {groups.length === 0 && <p className="rail-why">No series match “{query.trim()}”.</p>}
      </div>
    </aside>
  );
}
