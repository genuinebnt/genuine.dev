"use client";

import { useRouter } from "next/navigation";
import type { Series } from "../lib/series";
import { topicColor } from "../lib/topic";

/** Grid-mode counterpart to `SeriesList`'s row. A full ordered part list
 *  doesn't fit a card, so this shows a part-count badge and a first/last-part
 *  preview instead — click through for the complete list. */
export function SeriesGridCard({ series }: { series: Series }) {
  const router = useRouter();
  const color = topicColor(series.topic);
  const href = `/series/${series.slug}`;
  const first = series.parts[0];
  const last = series.parts[series.parts.length - 1];

  return (
    <div
      className="feat-card"
      onClick={() => router.push(href)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          router.push(href);
        }
      }}
      role="link"
      tabIndex={0}
      aria-label={`Open ${series.name} series`}
    >
      <div className="fc-bar" style={{ background: color }} />
      <div className="fc-body">
        <div className="fc-toprow">
          {series.topic && (
            <span className="fc-tag" style={{ color }}>
              {series.topic}
            </span>
          )}
          <span className="pt-tag">
            {series.parts.length} {series.parts.length === 1 ? "part" : "parts"}
          </span>
        </div>
        <div className="fc-title">{series.name}</div>
        {first?.summary && <div className="fc-summary">{first.summary}</div>}
        {first && (
          <div className="fc-parts-preview">
            <b>{String(first.part).padStart(2, "0")}</b> {first.title}
            {last && last !== first && (
              <>
                <br />
                <b>{String(last.part).padStart(2, "0")}</b> {last.title}
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
