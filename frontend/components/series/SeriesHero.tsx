"use client";

import Link from "next/link";
import { postPath } from "../../lib/cmsPages";
import { useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { heroTitle, plannedLabel, seriesReading, type SeriesReading } from "../../lib/seriesView";
import { FollowSeries } from "./FollowSeries";
import type { TopicLabel } from "./topicLabel";

/** The open series: what it is, how far this reader is, and the way back in. */
export function SeriesHero({ series, topic }: { series: SeriesRecord; topic: TopicLabel | null }) {
  const history = useReadHistory();
  const reading = seriesReading(series, (slug) => history[slug]?.percent ?? 0);
  const { lead, accent } = heroTitle(series.name);
  const planned = plannedLabel(series);
  const hasParts = series.parts.length > 0;

  return (
    <section className="hero-pn">
      <div className="sr-hero-badges">
        <span className="k-pill solid">SERIES</span>
        {topic && (
          <span className="k-tp" style={{ "--c": topic.color } as React.CSSProperties}>
            {topic.label}
          </span>
        )}
        {planned && <span className="k-pill c k-st-draft">{planned}</span>}
      </div>
      <h1 className="h-hero">
        {lead}
        <em className="rgb">{accent}</em>
      </h1>
      <p className="k-lede">{hasParts ? series.description : "Parts appear here as they are published."}</p>
      {hasParts && (
        <div className="sr-hero-foot">
          <div>
            <ReadingPhase reading={reading} />
            <ReadingSegments series={series} reading={reading} />
          </div>
          <div className="sr-hero-acts">
            <ResumeLink reading={reading} />
            <FollowSeries series={series} label="Follow series" />
          </div>
        </div>
      )}
    </section>
  );
}

function ReadingPhase({ reading }: { reading: SeriesReading }) {
  const total = reading.parts.length;
  if (reading.stage === "reading" && reading.next) {
    return (
      <div className="k-phase cur big">
        Reading · part {reading.next.part.part} of {total}
        <span>{reading.minutesLeft} min left</span>
      </div>
    );
  }
  if (reading.stage === "finished") {
    return (
      <div className="k-phase done big">
        Read · {total} of {total}
        <span>{reading.totalMinutes} min</span>
      </div>
    );
  }
  return (
    <div className="k-phase ahead big">
      {total} {total === 1 ? "part" : "parts"}
      <span>{reading.totalMinutes} min</span>
    </div>
  );
}

/** One segment per part, the planned ones outlined, so the bar shows how much of the plan is written as well as read. */
function ReadingSegments({ series, reading }: { series: SeriesRecord; reading: SeriesReading }) {
  const count = reading.parts.length + series.planned_parts.length;
  return (
    <div className="k-segs" style={{ gridTemplateColumns: `repeat(${count}, 1fr)` }}>
      {reading.parts.map((p) => (
        <span
          key={p.part.slug}
          className={p.state === "done" ? "y" : reading.stage === "reading" && p === reading.next ? "v k-grow" : undefined}
        />
      ))}
      {series.planned_parts.map((title) => (
        <span key={title} className="plan" />
      ))}
    </div>
  );
}

function ResumeLink({ reading }: { reading: SeriesReading }) {
  const target = reading.next ?? reading.parts[0];
  if (!target) return null;
  const label =
    reading.stage === "reading"
      ? `Continue part ${target.part.part}`
      : reading.stage === "finished"
        ? "Read part 1 again"
        : "Start part 1";
  return (
    <Link className="k-btn lg go" href={postPath(target.part.slug)} style={{ background: "var(--vio)", borderColor: "var(--vio)" }}>
      {label}
    </Link>
  );
}
