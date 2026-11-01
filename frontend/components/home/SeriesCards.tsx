"use client";

import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import { plural, seriesStage, type PartState, type SeriesStage } from "../../lib/home";
import { useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";

const STATUS = {
  in_progress: { label: "IN PROGRESS", color: "var(--vio)" },
  complete: { label: "COMPLETE", color: "var(--grn)" },
} as const;

const BOX: Record<PartState, string> = { read: "bx g", current: "bx f", unread: "bx", planned: "bx d" };
const SEG: Record<PartState, string> = { read: "y", current: "c", unread: "", planned: "" };

function phaseLine(stage: SeriesStage): { cls: string; text: string; end: string } {
  const of = `${stage.read} of ${stage.total}`;
  switch (stage.phase) {
    case "done":
      return { cls: "k-phase done", text: `Finished · ${of}`, end: "✓" };
    case "reading":
      return { cls: "k-phase cur", text: `Reading · ${of}`, end: `${stage.minutesLeft} min` };
    case "ahead":
      return { cls: "k-phase ahead", text: `Not started · ${of}`, end: `${stage.minutesLeft} min` };
  }
}

/** Series as stage cards: the parts as boxes, and this reader's phase through them. */
export function SeriesCards({ series }: { series: SeriesRecord[] }) {
  const history = useReadHistory();
  const percentOf = (slug: string) => history[slug]?.percent ?? null;

  return (
    <div className="k-g3 k-stag">
      {series.map((s, i) => {
        const stage = seriesStage(s, percentOf);
        const phase = phaseLine(stage);
        const status = STATUS[s.status];
        return (
          <Link key={s.slug} className="k-card k-lift" href={`/series/${s.slug}`} style={{ "--i": i } as CSSProperties}>
            <div className="top">
              <span className="ttl">{s.name}</span>
              <span className="tag" style={{ color: status.color }}>
                {status.label}
              </span>
            </div>
            <div className="dia">
              <div className="row">
                {stage.parts.map((state, n) => (
                  <Fragment key={n}>
                    {n > 0 && <span className="ar">→</span>}
                    <span className={BOX[state]}>{n + 1}</span>
                  </Fragment>
                ))}
              </div>
              <span className="k-cap">
                {plural(s.parts.length, "part")}
                {s.planned_parts.length > 0 && ` · ${s.planned_parts.length} planned`}
              </span>
            </div>
            <p className="body">{s.description}</p>
            <div>
              <div className={phase.cls}>
                {phase.text}
                <span>{phase.end}</span>
              </div>
              <div className="k-segs" style={{ gridTemplateColumns: `repeat(${stage.total}, 1fr)` }}>
                {stage.parts.slice(0, stage.total).map((state, n) => (
                  <span key={n} className={SEG[state]} />
                ))}
              </div>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
