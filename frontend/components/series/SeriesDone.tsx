"use client";

import Link from "next/link";
import { useState } from "react";
import { useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { completionSummary, seriesAfter, seriesReading, seriesTags } from "../../lib/seriesView";

/**
 * The series completion card (ReaderPlus board): shown once this reader has read every
 * published part, on the series page and under the last part. Nothing before that.
 */
export function SeriesDone({ series, list }: { series: SeriesRecord; list: SeriesRecord[] }) {
  const history = useReadHistory();
  const [copied, setCopied] = useState(false);
  const percentOf = (slug: string) => history[slug]?.percent ?? 0;
  const finished = (s: SeriesRecord) => seriesReading(s, percentOf).stage === "finished";
  if (!finished(series)) return null;

  const next = seriesAfter(list, series.slug, finished);
  const count = series.parts.length;
  // The board sets the whole name in the gradient, with the house full stop.
  const name = /[.!?]$/.test(series.name) ? series.name : `${series.name}.`;

  const share = async () => {
    const url = new URL(`/series/${series.slug}`, window.location.origin).toString();
    if (typeof navigator.share === "function") {
      await navigator.share({ title: series.name, url }).catch(() => undefined);
      return;
    }
    await navigator.clipboard.writeText(url);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  return (
    <section className="done" aria-label="Series finished">
      <span className="medal">
        <b>
          {count}/{count}
        </b>
      </span>
      <h3>
        You finished <em className="rgb">{name}</em>
      </h3>
      <p>{completionSummary(series)}</p>
      {seriesTags(series).length > 0 && (
        <div className="k-chips">
          {seriesTags(series).map((tag) => (
            <Link key={tag} className="k-chip sm" href={`/writing?tag=${encodeURIComponent(tag)}`}>
              #{tag}
            </Link>
          ))}
        </div>
      )}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 8 }}>
        {next && (
          <Link className="k-btn go" href={`/series/${next.slug}`}>
            Next: {next.name}
          </Link>
        )}
        <button className="k-btn" type="button" onClick={share}>
          {copied ? "✓ Copied" : "Share"}
        </button>
      </div>
    </section>
  );
}
