import type { ReactNode } from "react";
import { seriesTopic, type SeriesRecord } from "../../lib/series";
import EmptyState from "../ui/EmptyState";
import { labelFor, type TopicLabel } from "./topicLabel";
import { SeriesDone } from "./SeriesDone";
import { SeriesDownload } from "./SeriesDownload";
import { SeriesHero } from "./SeriesHero";
import { SeriesOutcomes } from "./SeriesOutcomes";
import AskSeriesCard from "../companion/AskSeriesCard";
import { SeriesParts } from "./SeriesParts";
import { SeriesPages } from "./SeriesPages";
import { SeriesRail } from "./SeriesRail";

/**
 * The Series board: every series in the rail, the open one beside it. `/series` and `/series/[slug]` both render this, and on a phone
 * both render every series as pages beside each other (`SeriesPages`), standing on the one in the address.
 */
export function SeriesPage({
  list,
  current,
  topics,
  covers,
}: {
  list: SeriesRecord[];
  current: SeriesRecord | undefined;
  topics: Record<string, TopicLabel>;
  /** Cover art by series slug, for the phone's cards. */
  covers: Record<string, ReactNode>;
}) {
  return (
    <>
      <SeriesPages list={list} topics={topics} covers={covers} />
      <div className="ly-page sr-page" style={{ "--c": "var(--vio)" } as React.CSSProperties}>
        <div className="ly-lay two rails-drawer">
          <SeriesRail list={list} currentSlug={current?.slug} />
          <div className="ly-cp" data-panel-main>
            {current ? (
              <>
                <SeriesHero series={current} topic={seriesTopic(current) ? labelFor(topics, seriesTopic(current)) : null} />
                <SeriesDone series={current} list={list} />
                <SeriesParts series={current} />
                <SeriesDownload series={current} />
                <SeriesOutcomes outcomes={current.outcomes} parts={current.parts} />
                <AskSeriesCard series={current.slug} />
              </>
            ) : (
              <EmptyState title="No series yet" query="series" text="Multi-part deep dives show up here once their first part is out." />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
