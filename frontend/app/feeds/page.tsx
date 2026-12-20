import type { Metadata } from "next";
import { FeedsPage } from "../../components/feeds/FeedsPage";
import { getPosts } from "../../lib/api";
import { feedRows } from "../../lib/feeds";
import { fetchSeriesList } from "../../lib/series";
import { fetchFeedSettings } from "../../lib/siteTheme";
import { fetchTopics } from "../../lib/topic";

export const metadata: Metadata = { title: "Feeds" };
export const dynamic = "force-dynamic";

export default async function Feeds() {
  const [topics, posts, series, settings] = await Promise.all([fetchTopics(), getPosts(), fetchSeriesList(), fetchFeedSettings()]);
  return <FeedsPage rows={feedRows(topics, posts, series, settings.topic_feeds)} topicFeeds={settings.topic_feeds} />;
}
