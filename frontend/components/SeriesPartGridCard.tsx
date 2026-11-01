"use client";

import { useRouter } from "next/navigation";
import type { CSSProperties } from "react";
import type { SeriesPart } from "../lib/series";
import { postPath } from "../lib/cmsPages";

/** Grid-mode counterpart to the series-detail list row — one card per part. */
export function SeriesPartGridCard({
  part,
  color,
}: {
  part: SeriesPart;
  color: string;
}) {
  const router = useRouter();
  const href = postPath(part.slug);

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
      aria-label={`Open part ${part.part}: ${part.title}`}
    >
      <div className="fc-body">
        <div className="fc-toprow">
          <span className="fc-dot" style={{ background: color }} aria-hidden />
          <span className="fc-tag" style={{ color }}>
            Part {part.part}
          </span>
          <span className="pt-tag">{part.reading_min} min</span>
        </div>
        <div className="fc-title">{part.title}</div>
        {part.summary && <div className="fc-summary">{part.summary}</div>}
      </div>
    </div>
  );
}
