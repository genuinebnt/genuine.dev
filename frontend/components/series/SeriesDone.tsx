"use client";

import { useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { FinishedCard } from "../ui/FinishedCard";
import { completionSummary, seriesAfter, seriesReading, seriesTags } from "../../lib/seriesView";

/**
 * A finished series: shown once this reader has read every published part, on the series page
 * and at the end of the last part. Nothing before that.
 */
export function SeriesDone({ series, list }: { series: SeriesRecord; list: SeriesRecord[] }) {
  const history = useReadHistory();
  const percentOf = (slug: string) => history[slug]?.percent ?? 0;
  const finished = (s: SeriesRecord) => seriesReading(s, percentOf).stage === "finished";
  if (!finished(series)) return null;

  const next = seriesAfter(list, series.slug, finished);

  return (
    <FinishedCard
      count={series.parts.length}
      name={series.name}
      line={completionSummary(series)}
      tags={seriesTags(series)}
      next={next ? { href: `/series/${next.slug}`, label: `Next: ${next.name}` } : undefined}
      path={`/series/${series.slug}`}
    />
  );
}
