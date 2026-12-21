"use client";

import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import { formatMinutes } from "../../lib/topicPage";
import { seriesStage, type PartState, type SeriesStage } from "../../lib/homeProgress";
import { useReadHistory } from "../../lib/readHistory";
import { totalReadingMin, type SeriesRecord } from "../../lib/series";
import StatusLabel from "../ui/StatusLabel";

const STATUS = {
  in_progress: { kind: "ongoing", color: "var(--vio)" },
  complete: { kind: "complete", color: "var(--grn)" },
} as const;

const BOX: Record<PartState, string> = { read: "bx g", current: "bx c", unread: "bx", planned: "bx d" };

/** Where this reader stands, in the words the card's progress line opens with. */
function standing(stage: SeriesStage, planned: number): { label: string; dim: boolean } {
  if (stage.phase === "ahead") return { label: "Not started", dim: true };
  if (stage.phase === "reading") return { label: `Reading · part ${stage.parts.indexOf("current") + 1}`, dim: false };
  return { label: planned > 0 ? "Caught up" : "Finished", dim: false };
}

/** Series as cards: each part as a named box, then this reader's progress through them (Refresh board 3). */
export function SeriesCards({ series }: { series: SeriesRecord[] }) {
  const history = useReadHistory();
  const percentOf = (slug: string) => history[slug]?.percent ?? null;

  return (
    <div className="feat-grid hm-sc-list k-stag">
      {series.map((s, i) => {
        const stage = seriesStage(s, percentOf);
        const status = STATUS[s.status];
        const planned = s.planned_parts.length;
        const now = standing(stage, planned);
        const names = [...s.parts.map((p) => p.label ?? String(p.part)), ...s.planned_parts];
        return (
          <div key={s.slug} className="k-cell" style={{ "--c": status.color, "--i": i } as CSSProperties}>
            <Link className="hm-sc" href={`/series/${s.slug}`}>
              <span className="top">
                <b>{s.name}</b>
                <StatusLabel kind={status.kind} />
              </span>
              <span className="steps">
                {stage.parts.map((state, n) => (
                  <Fragment key={n}>
                    {n > 0 && <i>→</i>}
                    <span className={BOX[state]}>
                      {names[n]}
                      {state === "planned" && <small>soon</small>}
                    </span>
                  </Fragment>
                ))}
              </span>
              <p>{s.description}</p>
              <span className="pg">
                <span className="l">
                  <b className={now.dim ? "dim" : undefined}>{now.label}</b>
                  <span>
                    {stage.read} of {stage.total}
                    {planned > 0 && " published"} · {formatMinutes(totalReadingMin(s))}
                  </span>
                </span>
                <span className="segs" style={{ gridTemplateColumns: `repeat(${stage.parts.length}, 1fr)` }}>
                  {stage.parts.map((state, n) => (
                    <span key={n} className={state === "read" ? "y" : state === "planned" ? "p" : undefined} />
                  ))}
                </span>
              </span>
            </Link>
          </div>
        );
      })}
    </div>
  );
}
