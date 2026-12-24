"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { postPath } from "../../lib/cmsPages";
import { seriesStage, seriesStep } from "../../lib/homeProgress";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import { totalReadingMin, type SeriesRecord } from "../../lib/series";
import { formatMinutes } from "../../lib/topicPage";
import { resumeReading } from "../../lib/resumeReading";
import { FollowSeries } from "../series/FollowSeries";
import TopicPill from "../ui/TopicPill";

/** Series colours: ongoing violet, complete green. */
export const seriesColor = (series: SeriesRecord) => (series.status === "complete" ? "var(--grn)" : "var(--vio)");

/** One segment per part: read, read so far, not opened, and the planned ones dashed. */
export function PartSegments({ series }: { series: SeriesRecord }) {
  const history = useReadHistory();
  return (
    <span className="pa-segs" aria-hidden="true">
      {series.parts.map(({ slug }) => {
        const percent = history[slug]?.percent ?? 0;
        return <i key={slug} data-read={percent >= READ_PERCENT || undefined} style={{ "--p": percent / 100 } as CSSProperties} />;
      })}
      {series.planned_parts.map((title) => (
        <i key={title} data-planned="" />
      ))}
    </span>
  );
}

/** A series as its first part's drawing with how much of it was read, and one button for what comes next. */
export function SeriesCard({ series, cover }: { series: SeriesRecord; cover: ReactNode }) {
  const history = useReadHistory();
  const stage = seriesStage(series, (slug) => history[slug]?.percent ?? null);
  const step = seriesStep(series, stage);
  const total = stage.parts.length;
  return (
    <article className="pa-ser" style={{ "--c": seriesColor(series) } as CSSProperties}>
      <span className="pa-cv">
        <TopicPill label={series.status === "complete" ? "Complete" : "Ongoing"} color={seriesColor(series)} />
        {cover}
        <span className="pa-of" role="img" aria-label={`${stage.read} of ${total} parts read`}>
          {stage.read}
          <small>/{total}</small>
        </span>
      </span>
      <div className="pa-under">
        <h3>
          <Link className="pa-whole" href={`/series/${series.slug}`}>
            {series.name}
          </Link>
        </h3>
        <p>{series.description}</p>
        <PartSegments series={series} />
        <div className="pa-foot">
          <span>{series.parts.length > 0 ? formatMinutes(totalReadingMin(series)) : "All parts planned"}</span>
          {step?.kind === "follow" && <FollowSeries series={series} label="Notify me" />}
          {step?.kind === "open" && (
            <Link className="k-btn" href={postPath(series.parts[step.index].slug)} onNavigate={() => resumeReading(series.parts[step.index].slug)} aria-label={`${step.verb}: ${series.parts[step.index].title}`}>
              {step.verb === "Continue" ? "Go on" : step.verb} →
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
