"use client";

import Link from "next/link";
import { Fragment, type CSSProperties } from "react";
import { postPath } from "../../lib/cmsPages";
import { useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { partNumber, plannedRows, seriesCardView, seriesReading, shortPartDate, type PartReading, type StepState } from "../../lib/seriesView";
import EmptyState from "../ui/EmptyState";
import StatusLabel from "../ui/StatusLabel";
import { FollowSeries } from "./FollowSeries";
import { labelFor, type TopicLabel } from "./topicLabel";

const STEP: Record<StepState, string | undefined> = { read: "d", current: "c", unread: "o", planned: undefined };

/** Series colours: ongoing violet, complete green, as on Home. */
function seriesColor(series: SeriesRecord): string {
  return series.status === "complete" ? "var(--grn)" : "var(--vio)";
}

/** `/series` on a phone (Refresh board 12): one card per series, each a single tap target. */
export function SeriesPhoneIndex({ list }: { list: SeriesRecord[] }) {
  return (
    <div className="sr-ph sr-ph-index">
      <h1 className="sr-vh">Series</h1>
      {list.length === 0 ? (
        <EmptyState title="No series yet" text="Multi-part deep dives show up here once their first part is out." />
      ) : (
        <div className="sr-cards k-stag">
          {list.map((series, i) => (
            <SeriesCard key={series.slug} series={series} index={i} linked />
          ))}
        </div>
      )}
    </div>
  );
}

/** `/series/[slug]` on a phone: the same card without its caption, then one row per part and the notify bar. */
export function SeriesPhoneDetail({ series, topics }: { series: SeriesRecord; topics: Record<string, TopicLabel> }) {
  const history = useReadHistory();
  const reading = seriesReading(series, (slug) => history[slug]?.percent ?? 0);
  const written = series.parts.length;
  const { next, folded } = plannedRows(series);
  const color = seriesColor(series);

  return (
    <div className="sr-ph">
      <SeriesCard series={series} index={0} detail />
      <div className="sr-rows k-stag" style={{ "--c": "var(--vio)" } as CSSProperties}>
        {reading.parts.map((p, i) => (
          <PartRowPhone key={p.part.slug} reading={p} topics={topics} index={i} />
        ))}
        {next && (
          <div className="sr-prow plan" style={{ "--i": written } as CSSProperties}>
            <span className="n">{partNumber(next.number)}</span>
            <b>{next.title}</b>
            <span className="k">
              <StatusLabel kind="soon" />
            </span>
            <span className="m">not out yet</span>
          </div>
        )}
        {folded && (
          <div className="sr-prow plan fold" style={{ "--i": written + 1 } as CSSProperties}>
            <span className="n">+{folded.count}</span>
            <b>{folded.titles.join(" · ")}</b>
            <span className="m">planned</span>
          </div>
        )}
        {written === 0 && !next && (
          <div className="sr-prow plan">
            <span className="n">01</span>
            <b>Part 1, in progress</b>
            <span className="k">
              <StatusLabel kind="soon" />
            </span>
            <span className="m">not out yet</span>
          </div>
        )}
      </div>
      {series.status === "in_progress" && (
        <div style={{ "--c": color } as CSSProperties}>
          <FollowSeries series={series} label={`Notify me when part ${written + 1} is out`} bar />
        </div>
      )}
    </div>
  );
}

function PartRowPhone({ reading, topics, index }: { reading: PartReading; topics: Record<string, TopicLabel>; index: number }) {
  const { part, percent, state } = reading;
  const topic = part.topic ? labelFor(topics, part.topic).label : null;
  const meta = [topic, `${part.reading_min} min`, part.date ? shortPartDate(part.date) : null].filter(Boolean).join(" · ");
  return (
    <Link
      className="sr-prow"
      href={postPath(part.slug)}
      style={{ "--i": index, ...(state === "done" ? { "--c": "var(--grn)" } : {}) } as CSSProperties}
    >
      <span className="n">{partNumber(part.part)}</span>
      <b data-vt-title>{part.title}</b>
      <span className="k">
        {state === "done" ? <StatusLabel kind="read" /> : state === "reading" ? <StatusLabel kind="progress" percent={Math.round(percent)} /> : null}
      </span>
      <span className="m">{meta}</span>
    </Link>
  );
}

/** One series as the board draws it: status, mono title, the pitch, numbered steps, part names, and the bar that says what to do next. */
function SeriesCard({ series, index, linked, detail }: { series: SeriesRecord; index: number; linked?: boolean; detail?: boolean }) {
  const history = useReadHistory();
  const card = seriesCardView(series, (slug) => history[slug]?.percent ?? 0);
  const { bar } = card;
  const Heading = detail ? "h1" : "h2";
  const title = linked ? (
    <Link className="sr-go" href={`/series/${series.slug}`}>
      {series.name}
    </Link>
  ) : (
    series.name
  );
  const barBody = (
    <>
      <span>{bar.text}</span>
      {bar.tone !== "wait" && <span aria-hidden>{bar.tone === "ok" ? "✓" : "→"}</span>}
    </>
  );

  return (
    <article className="sr-card" style={{ "--c": seriesColor(series), "--i": index } as CSSProperties}>
      <div className="top">
        <StatusLabel kind={series.status === "complete" ? "complete" : "ongoing"} />
        <Heading className="t">{title}</Heading>
      </div>
      <p>{series.description}</p>
      <div className="sr-steps" aria-hidden>
        {card.steps.map((state, n) => (
          <Fragment key={n}>
            {n > 0 && <u />}
            <i className={STEP[state]}>{n + 1}</i>
          </Fragment>
        ))}
      </div>
      {(card.publishedNames.length > 0 || card.plannedNames.length > 0) && (
        <p className="sr-names">
          {card.publishedNames.length > 0 && <b>{card.publishedNames.join(" · ")}</b>}
          {card.publishedNames.length > 0 && card.plannedNames.length > 0 && " · "}
          {card.plannedNames.join(" · ")}
        </p>
      )}
      {/* A finished series' own page says so once, in the card under the parts (`SeriesDone`). */}
      {bar.target ? (
        <Link className={`sr-bar ${bar.tone}`} href={postPath(bar.target.slug)} style={{ "--w": `${bar.percent}%` } as CSSProperties}>
          {barBody}
        </Link>
      ) : detail && bar.tone === "ok" ? null : (
        <div className={`sr-bar ${bar.tone}`}>{barBody}</div>
      )}
      {!detail && (
        <div className="sr-cap">
          <span>{card.caption[0]}</span>
          <span>{card.caption[1]}</span>
        </div>
      )}
    </article>
  );
}
