import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPostsOrThrow } from "../../../lib/api";
import { fetchSeriesList } from "../../../lib/series";
import { fetchFeedSettings } from "../../../lib/siteTheme";
import { fetchTopics } from "../../../lib/topic";
import { fetchPopular } from "../../../lib/popular";
import {
  buildTopicRail,
  popularIn,
  postsInTopic,
  relatedTopics,
  seriesInTopic,
  startHere,
  tagCounts,
  topicFacts,
} from "../../../lib/topicPage";
import { CARD_HEIGHT, CARD_WIDTH, sectionImagePath } from "../../../lib/socialCard";
import TopicView from "../../../components/topic/TopicView";
import { timed } from "../../../lib/speed/timed";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ topic: string }> };

async function loadTopic(raw: string) {
  const key = decodeURIComponent(raw).toLowerCase();
  const [posts, topics, series, ranked, feeds] = await Promise.all([
    getPostsOrThrow(),
    fetchTopics(),
    fetchSeriesList(),
    fetchPopular(30, 20),
    fetchFeedSettings(),
  ]);
  const rail = buildTopicRail(posts, topics);
  const topic = rail.find((entry) => entry.key === key);
  if (!topic) return null;
  const own = postsInTopic(posts, key);
  const picked = topics.find((record) => record.key === key)?.start_here ?? [];
  const topicSeries = seriesInTopic(series, key);
  return {
    rail,
    topic,
    posts: own,
    tags: tagCounts(own),
    path: startHere(own, picked, topicSeries),
    series: topicSeries,
    related: relatedTopics(rail, key),
    popular: popularIn(own, ranked.map((item) => item.slug)).slice(0, 5),
    facts: topicFacts(own),
    topicFeeds: feeds.topic_feeds,
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { topic } = await params;
  const loaded = await loadTopic(topic);
  if (!loaded) return {};
  const { key, label, description } = loaded.topic;
  const summary = description || `Articles on ${label}.`;
  const image = {
    url: sectionImagePath(`topic/${encodeURIComponent(key)}`, [label, loaded.topic.color]),
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  };
  return {
    title: label,
    description: summary,
    openGraph: { title: label, description: summary, type: "website", images: [image] },
    twitter: { card: "summary_large_image", title: label, description: summary, images: [image.url] },
    alternates: {
      canonical: `/topics/${key}`,
      types: loaded.topicFeeds
        ? {
            "application/rss+xml": `/topics/${key}.xml`,
            "application/atom+xml": `/topics/${key}.atom`,
            "application/feed+json": `/topics/${key}.json`,
          }
        : {},
    },
  };
}

/** One topic: its hero, reading path, series, neighbourhood of related topics, most read and latest. */
export default timed(async function TopicPage({ params }: Params) {
  const { topic } = await params;
  const loaded = await loadTopic(topic);
  if (!loaded) notFound();
  return <TopicView {...loaded} />;
});
