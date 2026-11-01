import type { Metadata } from "next";
import { fetchSeriesList } from "../../lib/series";
import { fetchTopics } from "../../lib/topic";
import { defaultSeries } from "../../lib/seriesView";
import { SeriesPage } from "../../components/series/SeriesPage";
import { topicLabels } from "../../components/series/topicLabel";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Series",
  description: "Multi-part deep dives, read in order.",
};

/** The index and a series share one page (Series board); the bare route opens on the series still being written. */
export default async function SeriesIndex() {
  const [list, topics] = await Promise.all([fetchSeriesList(), fetchTopics()]);
  return <SeriesPage list={list} current={defaultSeries(list)} topics={topicLabels(topics)} />;
}
