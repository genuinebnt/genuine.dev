"use client";

import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { postPath } from "../../lib/cmsPages";
import { seriesStage, seriesStep, type PartState } from "../../lib/homeProgress";
import { useReadHistory } from "../../lib/readHistory";
import { seriesTopic, totalReadingMin, type SeriesRecord } from "../../lib/series";
import { heroTitle, partNumber, resumeLabel, seriesReading, shortPartDate, type PartReading } from "../../lib/seriesView";
import { formatMinutes } from "../../lib/topicPage";
import EmptyState from "../ui/EmptyState";
import StatusLabel from "../ui/StatusLabel";
import TopicPill from "../ui/TopicPill";
import { FollowSeries } from "./FollowSeries";
import { labelFor, type TopicLabel } from "./topicLabel";

const SEG: Record<PartState, string | undefined> = { read: "y", current: "c", unread: undefined, planned: "p" };

/** Series colours: ongoing violet, complete green, as on Home. */
function seriesColor(series: SeriesRecord): string {
  return series.status === "complete" ? "var(--grn)" : "var(--vio)";
}

/** `/series` on a phone: the page's name, then one cover card per series. */
export function SeriesPhoneIndex({ list, covers }: { list: SeriesRecord[]; covers: Record<string, ReactNode> }) {
  return (
    <div className="sr-ph sr-ph-index">
      <header className="sr-ph-head">
        <div>
          <span className="k-eyebrow">
            <span className="dot" />
            Series
          </span>
          <h1>
            Read in <em className="rgb">order.</em>
          </h1>
        </div>
        <p>
          <b>{list.length}</b>
          series
        </p>
      </header>
      {list.length === 0 ? (
        <EmptyState title="No series yet" text="Multi-part deep dives show up here once their first part is out." />
      ) : (
        <div className="sr-cards k-stag">
          {list.map((series, i) => (
            <SeriesCard key={series.slug} series={series} cover={covers[series.slug]} index={i} />
          ))}
        </div>
      )}
    </div>
  );
}

function SeriesCard({ series, cover, index }: { series: SeriesRecord; cover: ReactNode; index: number }) {
  const history = useReadHistory();
  const stage = seriesStage(series, (slug) => history[slug]?.percent ?? null);
  const step = seriesStep(series, stage);
  const planned = series.planned_parts.length;
  const facts = [series.parts.length > 0 ? formatMinutes(totalReadingMin(series)) : null, planned > 0 ? `${planned} coming` : null].filter(Boolean).join(" · ");
  const href = `/series/${series.slug}`;

  return (
    <article className="sr-card" style={{ "--c": seriesColor(series), "--i": index } as CSSProperties}>
      <Band series={series} cover={cover} href={href} />
      <div className="sr-body">
        <div className="sr-title">
          <h2>
            <Link className="sr-go" href={href}>
              {series.name}
            </Link>
          </h2>
          <span className="sr-count">
            {stage.read}
            <small>/{stage.parts.length}</small>
          </span>
        </div>
        <p>{series.description}</p>
        <Segments states={stage.parts} />
        <div className="sr-foot">
          <span>{facts}</span>
          {step?.kind === "follow" && <FollowSeries series={series} label="Notify me" />}
          {step?.kind === "open" && (
            <Link className="k-btn sr-next" href={postPath(series.parts[step.index].slug)}>
              {step.verb === "Continue" ? `Continue part ${series.parts[step.index].part} →` : `${step.verb} →`}
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}

/** `/series/[slug]` on a phone: the series over its cover, then every part, written and planned, one row each. */
export function SeriesPhoneDetail({ series, topics, cover }: { series: SeriesRecord; topics: Record<string, TopicLabel>; cover: ReactNode }) {
  const history = useReadHistory();
  const reading = seriesReading(series, (slug) => history[slug]?.percent ?? 0);
  const stage = seriesStage(series, (slug) => history[slug]?.percent ?? null);
  const written = series.parts.length;
  const planned = series.planned_parts.length;
  const topic = seriesTopic(series) ? labelFor(topics, seriesTopic(series)) : null;
  const { lead, accent } = heroTitle(series.name);
  const target = reading.next ?? reading.parts[0];
  const facts = [
    written > 0 ? `${written} ${written === 1 ? "part" : "parts"}` : null,
    written > 0 ? formatMinutes(reading.totalMinutes) : null,
    planned > 0 ? `${planned} planned` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div className="sr-ph" style={{ "--c": seriesColor(series) } as CSSProperties}>
      <article className="sr-card">
        <Band series={series} cover={cover} />
        <div className="sr-body">
          <div className="sr-meta">
            {topic && <TopicPill label={topic.label} color={topic.color} />}
            <span>{facts}</span>
          </div>
          <h1 className="vt-headline">
            {lead}
            <em className="rgb">{accent}</em>
          </h1>
          <p>{written > 0 ? series.description : "Parts appear here as they are published."}</p>
          <Segments states={stage.parts} />
          <div className="sr-acts">
            {target && (
              <Link className="k-btn sr-next" href={postPath(target.part.slug)}>
                {resumeLabel(reading)} →
              </Link>
            )}
            {series.status === "in_progress" && <FollowSeries series={series} label={target ? "Follow" : "Notify me when part 1 is out"} />}
          </div>
        </div>
      </article>
      {/* Violet whatever the series, so that green only ever means read. */}
      <div className="sr-parts-ph k-stag" style={{ "--c": "var(--vio)" } as CSSProperties}>
        {reading.parts.map((p, i) => (
          <PartRow key={p.part.slug} reading={p} next={reading.stage === "reading" && p === reading.next} index={i} />
        ))}
        {series.planned_parts.map((title, i) => (
          <div key={title} className="sr-part soon" style={{ "--i": written + i } as CSSProperties}>
            <span className="n">{partNumber(written + i + 1)}</span>
            <b>{title}</b>
            <span className="m">not out yet</span>
            <em>Soon</em>
          </div>
        ))}
      </div>
    </div>
  );
}

function PartRow({ reading, next, index }: { reading: PartReading; next: boolean; index: number }) {
  const { part, percent, state } = reading;
  const meta = [`${part.reading_min} min`, part.date ? shortPartDate(part.date) : null, state === "reading" ? `${Math.round(percent)}% read` : null]
    .filter(Boolean)
    .join(" · ");
  const tone = state === "done" ? " done" : next ? " next" : "";
  return (
    <Link className={`sr-part${tone}`} href={postPath(part.slug)} style={{ "--i": index } as CSSProperties}>
      <span className="n">{partNumber(part.part)}</span>
      <b data-vt-title>{part.title}</b>
      <span className="m">{meta}</span>
      {state === "done" ? <em>Read</em> : next ? <em>Next</em> : null}
    </Link>
  );
}

/** The cover across a card, with the series' status on it; on the list it is one more way into the series. */
function Band({ series, cover, href }: { series: SeriesRecord; cover: ReactNode; href?: string }) {
  const inner = (
    <>
      <span className="cv">{cover}</span>
      <StatusLabel kind={series.status === "complete" ? "complete" : "ongoing"} />
    </>
  );
  return href ? (
    <Link className="sr-band" href={href} aria-hidden="true" tabIndex={-1}>
      {inner}
    </Link>
  ) : (
    <div className="sr-band">{inner}</div>
  );
}

/** One segment per part: read, the one being read, unread, and the planned ones dashed. */
function Segments({ states }: { states: PartState[] }) {
  return (
    <span className="sr-segs" style={{ gridTemplateColumns: `repeat(${states.length}, 1fr)` }} aria-hidden="true">
      {states.map((state, n) => (
        <span key={n} className={SEG[state]} />
      ))}
    </span>
  );
}
