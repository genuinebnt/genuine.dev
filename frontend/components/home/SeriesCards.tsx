"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { postPath } from "../../lib/cmsPages";
import { seriesStage, type PartState, type SeriesStage } from "../../lib/homeProgress";
import { useReadHistory } from "../../lib/readHistory";
import { totalReadingMin, type SeriesRecord } from "../../lib/series";
import { formatMinutes } from "../../lib/topicPage";
import { FollowSeries } from "../series/FollowSeries";
import StatusLabel from "../ui/StatusLabel";

const STATUS = {
  in_progress: { kind: "ongoing", color: "var(--vio)" },
  complete: { kind: "complete", color: "var(--grn)" },
} as const;

const SEG: Record<PartState, string | undefined> = { read: "y", current: undefined, unread: undefined, planned: "p" };

/** What the card's one button does for this reader: continue at the part they are on, start, follow for the next, or read again. */
function nextStep(series: SeriesRecord, stage: SeriesStage): { href: string; label: string } | { follow: true } {
  const parts = series.parts;
  const planned = series.planned_parts.length > 0;
  if (stage.phase === "done") {
    return planned ? { follow: true } : { href: postPath(parts[0].slug), label: "Read again →" };
  }
  if (stage.phase === "reading") return { href: postPath(parts[Math.max(0, stage.parts.indexOf("current"))].slug), label: "Continue →" };
  return { href: postPath(parts[0].slug), label: "Start →" };
}

/**
 * Series as cover cards (Refresh board 41, option B): a cover with the reader's count over it, the status, the
 * description, a segment bar and one button that says what to do next. A narrow cell shrinks the card to a row.
 */
export function SeriesCards({ series, covers }: { series: SeriesRecord[]; covers: Record<string, ReactNode> }) {
  const history = useReadHistory();
  const percentOf = (slug: string) => history[slug]?.percent ?? null;

  return (
    <div className="feat-grid hm-ss-list k-stag">
      {series.map((s, i) => {
        const stage = seriesStage(s, percentOf);
        const status = STATUS[s.status];
        const total = stage.parts.length;
        const planned = s.planned_parts.length;
        const step = s.parts.length > 0 ? nextStep(s, stage) : null;
        const detail = stage.phase === "done" && planned > 0 ? `${stage.total} of ${stage.total} published` : `${stage.read} of ${stage.total} read`;
        return (
          <div key={s.slug} className="k-cell" style={{ "--c": status.color, "--i": i } as CSSProperties}>
            <article className="hm-ss k-lift">
              <Link className="top" href={`/series/${s.slug}`} aria-hidden="true" tabIndex={-1}>
                <span className="cv">{covers[s.slug]}</span>
                <span className="st">
                  <StatusLabel kind={status.kind} />
                </span>
                <span className="ct">
                  {stage.read}
                  <small>/{total}</small>
                </span>
              </Link>
              <div className="bd">
                <div className="m">
                  <span className="st">
                    <StatusLabel kind={status.kind} />
                  </span>
                  <span>{formatMinutes(totalReadingMin(s))}</span>
                </div>
                <h4>
                  <Link href={`/series/${s.slug}`}>{s.name}</Link>
                </h4>
                <p>{s.description}</p>
                <span className="segs" style={{ gridTemplateColumns: `repeat(${total}, 1fr)` }}>
                  {stage.parts.map((state, n) => (
                    <span key={n} className={SEG[state]} />
                  ))}
                </span>
                <div className="ft">
                  <span className="m">
                    <span>{detail}</span>
                    <span className="min">{formatMinutes(totalReadingMin(s))}</span>
                  </span>
                  {step && "follow" in step && <FollowSeries series={s} label="Notify me" size="xs" />}
                  {step && "href" in step && (
                    <Link className={stage.phase === "done" ? "k-btn xs" : "k-btn xs hm-ss-go"} href={step.href}>
                      {step.label}
                    </Link>
                  )}
                </div>
              </div>
            </article>
          </div>
        );
      })}
    </div>
  );
}
