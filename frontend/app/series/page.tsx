import type { Metadata } from "next";
import { getPosts } from "../../lib/api";
import { withDefaultCovers } from "../../lib/cover/defaults";
import { defaultSeries, fetchSeriesList } from "../../lib/series";
import { fetchTopics } from "../../lib/topic";
import { SeriesPage } from "../../components/series/SeriesPage";
import { seriesCovers } from "../../components/series/seriesCovers";
import { topicLabels } from "../../components/series/topicLabel";
import { timed } from "../../lib/speed/timed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Series",
  description: "Multi-part deep dives, read in order.",
};

/** The index and a series share one page (Series board); the bare route opens on the series still being written. */
export default timed(async function SeriesIndex() {
  const [list, topics, posts] = await Promise.all([fetchSeriesList(), fetchTopics(), getPosts()]);
  const covers = seriesCovers(list, withDefaultCovers(posts, topics));
  return <SeriesPage list={list} current={defaultSeries(list)} topics={topicLabels(topics)} covers={covers} />;
});
