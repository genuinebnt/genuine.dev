"use client";

import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import { seriesTopic, type SeriesRecord } from "../lib/series";
import { topicColor } from "../lib/topic";
import { docBreadcrumb } from "../lib/breadcrumb";

/** Grid-mode counterpart to `SeriesList`'s row. A full ordered part list
 *  doesn't fit a card, so this shows a part-count badge and a first/last-part
 *  preview instead — click through for the complete list. */
export function SeriesGridCard({ series }: { series: SeriesRecord }) {
  const router = useRouter();
  const color = topicColor(seriesTopic(series));
  const href = `/series/${series.slug}`;
  const first = series.parts[0];
  const last = series.parts[series.parts.length - 1];

  return (
    <div
      className="feat-card"
      style={{ "--item-acc": color } as CSSProperties}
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
      <div className="fc-body">
        <div className="fc-toprow">
          <span className="fc-dot" style={{ background: color }} aria-hidden />
          {seriesTopic(series) && (
            <span className="fc-tag" style={{ color }}>
              {seriesTopic(series)}
            </span>
          )}
          <span className="pt-tag">
            {series.parts.length} {series.parts.length === 1 ? "part" : "parts"}
          </span>
        </div>
        <div className="fc-path">{docBreadcrumb("series", series.slug, seriesTopic(series))}</div>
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
