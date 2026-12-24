"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { CSSProperties, ReactNode } from "react";
import { postPath } from "../../lib/cmsPages";
import { formatDay } from "../../lib/dates";
import { minutesLeft } from "../../lib/homeProgress";
import { PUBLIC_AREAS } from "../../lib/navigation";
import { plural } from "../../lib/plural";
import { useReadHistory } from "../../lib/readHistory";
import { seriesTopic, type SeriesRecord } from "../../lib/series";
import { heroTitle, partNumber, seriesReading, type PartReading } from "../../lib/seriesView";
import { topicColor } from "../../lib/topic";
import { formatMinutes, partName } from "../../lib/topicPage";
import { resumeReading } from "../../lib/resumeReading";
import AskSeriesCard from "../companion/AskSeriesCard";
import { PageHead, PartHead } from "../phone/PageHead";
import { PhonePages, type PhonePage } from "../phone/PhonePages";
import { PartSegments, SeriesCard } from "../phone/SeriesParts";
import EmptyState from "../ui/EmptyState";
import TopicPill from "../ui/TopicPill";
import FillBar from "../ui/FillBar";
import { FollowSeries } from "./FollowSeries";
import { SeriesDone } from "./SeriesDone";
import { SeriesDownload } from "./SeriesDownload";
import { SeriesOutcomes } from "./SeriesOutcomes";
import { labelFor, type TopicLabel } from "./topicLabel";

const countOfParts = (n: number) => plural(n, "part");

/** Series on a phone (Refresh board 55): every series as a card, then a page for each, one swipe apart. */
export function SeriesPages({ list, topics, covers }: { list: SeriesRecord[]; topics: Record<string, TopicLabel>; covers: Record<string, ReactNode> }) {
  const pathname = usePathname();
  const pages: PhonePage[] = [
    {
      label: "All",
      title: "Series",
      href: "/series",
      count: list.length,
      body: (
        <>
          <PageHead
            aside={
              <span className="pa-total" aria-hidden="true">
                {list.length}
              </span>
            }
          >
            Read in <em className="rgb">order.</em>
          </PageHead>
          {list.length === 0 && <EmptyState title="No series yet" query="series" text="Multi-part deep dives show up here once their first part is out." />}
          {list.map((series) => (
            <SeriesCard key={series.slug} series={series} cover={covers[series.slug]} />
          ))}
        </>
      ),
    },
    ...list.map((series) => ({ label: series.name, href: `/series/${series.slug}`, body: <OneSeries series={series} list={list} topics={topics} /> })),
  ];
  const at = pages.findIndex((page) => page.href === decodeURI(pathname));
  return <PhonePages color={PUBLIC_AREAS.series.color} pages={pages} at={Math.max(0, at)} />;
}

function OneSeries({ series, list, topics }: { series: SeriesRecord; list: SeriesRecord[]; topics: Record<string, TopicLabel> }) {
  const history = useReadHistory();
  const reading = seriesReading(series, (slug) => history[slug]?.percent ?? 0);
  const written = series.parts.length;
  const planned = series.planned_parts.length;
  const topic = seriesTopic(series) ? labelFor(topics, seriesTopic(series)) : null;
  const { lead, accent } = heroTitle(series.name);
  const target = reading.next ?? reading.parts[0];
  const going = reading.stage === "reading";
  const follows = series.status === "in_progress";
  return (
    <>
      <article className="pa-top" style={{ "--c": "var(--vio)" } as CSSProperties}>
        <div className="sq-tags">
          <span className="sq-tag">SERIES</span>
          {topic && <TopicPill label={topic.label} color={topic.color} />}
          {planned > 0 && <span className="sq-tag open">{planned} PLANNED</span>}
        </div>
        <h1>
          {lead}
          <em className="rgb">{accent}</em>
        </h1>
        {series.description && <p>{series.description}</p>}
        <PartSegments series={series} />
        <p className="pa-facts">
          <span>{countOfParts(written)} out</span>
          {written > 0 && <span>{formatMinutes(reading.totalMinutes)}</span>}
        </p>
        <div className="sq-acts">
          {target && (
            <Link className="k-btn" href={postPath(target.part.slug)} onNavigate={() => resumeReading(target.part.slug)}>
              {going ? `Go on, part ${target.part.part}` : reading.stage === "finished" ? "Read it again" : "Start part 1"}
            </Link>
          )}
          {follows && <FollowSeries series={series} label={written > 0 ? "Follow series" : "Notify me"} />}
        </div>
      </article>
      <SeriesDone series={series} list={list} />

      <PartHead aside={<span>{planned > 0 ? `${written} + ${planned} planned` : written}</span>}>Parts</PartHead>
      <ol className="sq-parts">
        {reading.parts.map((entry) => (
          <li key={entry.part.slug}>
            <Part entry={entry} />
          </li>
        ))}
        {series.planned_parts.map((title, index) => (
          <li key={title} className="sq-part" data-state="planned">
            <span className="sq-no">{partNumber(written + index + 1)}</span>
            <b>{title}</b>
            <FollowSeries series={series} label="Notify me" />
          </li>
        ))}
      </ol>
      <div className="sq-more">
        <SeriesDownload series={series} />
        <SeriesOutcomes outcomes={series.outcomes} parts={series.parts} />
        <AskSeriesCard series={series.slug} />
      </div>
    </>
  );
}

function Part({ entry: { part, percent, state } }: { entry: PartReading }) {
  const length = state === "done" ? "Read" : state === "reading" ? `${minutesLeft(part.reading_min, percent)} min left` : `${part.reading_min} min`;
  return (
    <Link className="sq-part" data-state={state} href={postPath(part.slug)} style={{ "--c": topicColor(part.topic ?? undefined) } as CSSProperties}>
      <span className="sq-no">{partNumber(part.part)}</span>
      <span>
        <b data-vt-title>{partName(part.title)}</b>
        <small>
          {length}
          {part.date && `, ${formatDay(part.date)}`}
        </small>
        {state === "reading" && <FillBar fraction={percent / 100} />}
      </span>
    </Link>
  );
}
