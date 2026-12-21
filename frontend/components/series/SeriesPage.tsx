import { seriesTopic, type SeriesRecord } from "../../lib/series";
import EmptyState from "../ui/EmptyState";
import { labelFor, type TopicLabel } from "./topicLabel";
import { SeriesDone } from "./SeriesDone";
import { SeriesDownload } from "./SeriesDownload";
import { SeriesHero } from "./SeriesHero";
import { SeriesOutcomes } from "./SeriesOutcomes";
import AskSeriesCard from "../companion/AskSeriesCard";
import { SeriesParts } from "./SeriesParts";
import { SeriesPhoneDetail, SeriesPhoneIndex } from "./SeriesPhone";
import { SeriesRail } from "./SeriesRail";
import OneRailLayout from "@/components/ui/OneRailLayout";

/**
 * The Series board: every series in the rail, the open one beside it. `/series` and `/series/[slug]` both render this.
 * On a phone (Refresh board 12) there is no rail: `/series` is the list of cards (`index`) and a series is one card with its parts.
 */
export function SeriesPage({
  list,
  current,
  topics,
  index = false,
}: {
  list: SeriesRecord[];
  current: SeriesRecord | undefined;
  topics: Record<string, TopicLabel>;
  /** The bare `/series` route: the desktop opens on `current`, the phone lists every series. */
  index?: boolean;
}) {
  return (
    <div className={`ly-page sr-page${index ? " sr-index" : ""}`} style={{ "--c": "var(--vio)" } as React.CSSProperties}>
      <OneRailLayout className="two" label="Pages">
        <SeriesRail list={list} currentSlug={current?.slug} />
        <div className="ly-cp">
          {index && <SeriesPhoneIndex list={list} />}
          {current ? (
            <>
              <div className="sr-desk">
                <SeriesHero series={current} topic={seriesTopic(current) ? labelFor(topics, seriesTopic(current)) : null} />
              </div>
              {!index && <SeriesPhoneDetail series={current} topics={topics} />}
              <SeriesDone series={current} list={list} />
              <div className="sr-desk">
                <SeriesParts series={current} />
              </div>
              <SeriesDownload series={current} />
              <SeriesOutcomes outcomes={current.outcomes} parts={current.parts} />
              <AskSeriesCard series={current.slug} />
            </>
          ) : (
            <EmptyState title="No series yet" text="Multi-part deep dives show up here once their first part is out." />
          )}
        </div>
      </OneRailLayout>
    </div>
  );
}
