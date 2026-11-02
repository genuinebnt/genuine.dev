import { seriesTopic, type SeriesRecord } from "../../lib/series";
import { labelFor, type TopicLabel } from "./topicLabel";
import { SeriesDone } from "./SeriesDone";
import { SeriesDownload } from "./SeriesDownload";
import { SeriesHero } from "./SeriesHero";
import { SeriesOutcomes } from "./SeriesOutcomes";
import { SeriesParts } from "./SeriesParts";
import { SeriesRail } from "./SeriesRail";

/** The Series board: every series in the rail, the open one beside it. `/series` and `/series/[slug]` both render this. */
export function SeriesPage({
  list,
  current,
  topics,
}: {
  list: SeriesRecord[];
  current: SeriesRecord | undefined;
  topics: Record<string, TopicLabel>;
}) {
  return (
    <div className="ly-page" style={{ "--c": "var(--vio)" } as React.CSSProperties}>
      <div className="ly-lay two">
        <SeriesRail list={list} currentSlug={current?.slug} topics={topics} />
        <div className="ly-cp">
          {current ? (
            <>
              <SeriesHero series={current} topic={seriesTopic(current) ? labelFor(topics, seriesTopic(current)) : null} />
              <SeriesDone series={current} list={list} />
              <SeriesParts series={current} />
              <SeriesDownload series={current} />
              <SeriesOutcomes outcomes={current.outcomes} />
            </>
          ) : (
            <div className="k-empty">
              <h4>No series yet</h4>
              <p>Multi-part deep dives show up here once their first part is out.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
