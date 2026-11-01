import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPosts } from "../../../lib/api";
import { fetchSeriesList } from "../../../lib/series";
import { fetchTopics } from "../../../lib/topic";
import {
  buildTopicRail,
  postsInTopic,
  seriesInTopic,
  startHere,
  tagCounts,
} from "../../../lib/topicPage";
import TopicView from "../../../components/topic/TopicView";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ topic: string }> };

async function loadTopic(raw: string) {
  const key = decodeURIComponent(raw).toLowerCase();
  const [posts, topics, series] = await Promise.all([getPosts(), fetchTopics(), fetchSeriesList()]);
  const rail = buildTopicRail(posts, topics);
  const topic = rail.find((entry) => entry.key === key);
  if (!topic) return null;
  const own = postsInTopic(posts, key);
  const picked = topics.find((record) => record.key === key)?.start_here ?? [];
  return {
    rail,
    topic,
    posts: own,
    tags: tagCounts(own),
    path: startHere(own, picked),
    series: seriesInTopic(series, key),
  };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { topic } = await params;
  const loaded = await loadTopic(topic);
  if (!loaded) return {};
  const { key, label, description } = loaded.topic;
  return {
    title: label,
    description: description || `Writing on ${label}.`,
    alternates: {
      canonical: `/topics/${key}`,
      types: { "application/rss+xml": `/topics/${key}.xml`, "application/feed+json": `/topics/${key}.json` },
    },
  };
}

/** One topic: its hero, its tags as filters over its posts, where to start, its series (board `Topic`). */
export default async function TopicPage({ params }: Params) {
  const { topic } = await params;
  const loaded = await loadTopic(topic);
  if (!loaded) notFound();
  return <TopicView {...loaded} />;
}
