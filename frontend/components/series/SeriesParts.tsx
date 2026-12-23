"use client";

import Link from "next/link";
import { postPath } from "../../lib/cmsPages";
import { plural } from "../../lib/plural";
import { useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { partNumber, seriesReading, shortPartDate, type PartReading } from "../../lib/seriesView";
import StatusLabel from "../ui/StatusLabel";
import { FollowSeries } from "./FollowSeries";

/** Every part in reading order with this reader's place in each, then the parts still planned. */
export function SeriesParts({ series }: { series: SeriesRecord }) {
  const history = useReadHistory();
  const reading = seriesReading(series, (slug) => history[slug]?.percent ?? 0);
  const written = series.parts.length;
  const planned = series.planned_parts.length;
  const count = planned ? `${written} + ${planned} planned` : plural(written, "part");

  return (
    <>
      <div className="k-sech">
        <span className="t">Parts</span>
        <span className="rule" />
        {written > 0 && <span className="c">{count}</span>}
      </div>
      <div className="sr-parts k-stag">
        {reading.parts.map((p, i) => (
          <PartRow key={p.part.slug} reading={p} current={reading.stage === "reading" && p === reading.next} index={i} />
        ))}
        {series.planned_parts.map((title, i) => (
          <div className="k-part soon" key={title} style={{ "--i": written + i } as React.CSSProperties}>
            <span className="no">{partNumber(written + i + 1)}</span>
            <div>
              <h4>{title}</h4>
              <p>Planned.</p>
            </div>
            <div className="st">
              <FollowSeries series={series} label="Notify me" size="xs" />
            </div>
          </div>
        ))}
        {written === 0 && planned === 0 && (
          <div className="k-part soon">
            <span className="no">01</span>
            <div>
              <h4>Part 1, in progress</h4>
              <p>Follow the series to hear when it lands.</p>
            </div>
            <div className="st">
              <FollowSeries series={series} label="Follow" size="xs" />
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function PartRow({ reading, current, index }: { reading: PartReading; current: boolean; index: number }) {
  const { part, percent, state } = reading;
  const date = part.date ? ` · ${shortPartDate(part.date)}` : "";
  return (
    <Link
      className={`k-part k-lift${current ? " cur" : state === "done" ? " done" : ""}`}
      href={postPath(part.slug)}
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className="no">{partNumber(part.part)}</span>
      <div>
        <h4>{part.title}</h4>
        {part.summary && <p>{part.summary}</p>}
      </div>
      <div className="st">
        {state === "done" ? <StatusLabel kind="read" /> : state === "reading" ? <StatusLabel kind="progress" percent={Math.round(percent)} /> : <StatusLabel kind="not-started" />}
        <span className="k-cap">
          {part.reading_min} min{date}
        </span>
      </div>
    </Link>
  );
}
