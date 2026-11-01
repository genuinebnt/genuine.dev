"use client";

import Link from "next/link";
import { postPath } from "../../lib/cmsPages";
import { useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { partNumber, seriesReading, type PartReading } from "../../lib/seriesView";
import { FollowSeries } from "./FollowSeries";

const shortDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", timeZone: "UTC" });

/** Every part in reading order with this reader's place in each, then the parts still planned. */
export function SeriesParts({ series }: { series: SeriesRecord }) {
  const history = useReadHistory();
  const reading = seriesReading(series, (slug) => history[slug]?.percent ?? 0);
  const written = series.parts.length;
  const planned = series.planned_parts.length;
  const count = planned ? `${written} + ${planned} planned` : `${written} ${written === 1 ? "part" : "parts"}`;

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
          <div className="sr-part soon" key={title} style={{ "--i": written + i } as React.CSSProperties}>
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
          <div className="sr-part soon">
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
  const date = part.date ? ` · ${shortDate.format(new Date(part.date))}` : "";
  const phase =
    state === "done" ? (
      <div className="k-phase done">Read</div>
    ) : state === "reading" ? (
      <div className="k-phase cur" style={{ "--c": "var(--vio)" } as React.CSSProperties}>
        {Math.round(percent)}% read
      </div>
    ) : (
      <div className="k-phase ahead">Not started</div>
    );
  return (
    <Link
      className={`sr-part k-lift${current ? " cur" : state === "done" ? " done" : ""}`}
      href={postPath(part.slug)}
      style={{ "--i": index } as React.CSSProperties}
    >
      <span className="no">{partNumber(part.part)}</span>
      <div>
        <h4>{part.title}</h4>
        {part.summary && <p>{part.summary}</p>}
      </div>
      <div className="st">
        {phase}
        <span className="k-cap">
          {part.reading_min} min{date}
        </span>
      </div>
    </Link>
  );
}
