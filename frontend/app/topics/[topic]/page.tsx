import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPostsOrThrow } from "../../../lib/api";
import { withDefaultCovers } from "../../../lib/cover/defaults";
import { fetchSeriesList } from "../../../lib/series";
import { fetchFeedSettings } from "../../../lib/siteTheme";
import { fetchTopics } from "../../../lib/topic";
import { fetchPopular } from "../../../lib/popular";
import {
  buildTopicRail,
  popularIn,
  postsInTopic,
  rankTopics,
  relatedTopics,
  seriesInTopic,
  startHere,
  tagCounts,
  topicCards,
  topicFacts,
} from "../../../lib/topicPage";
import { worldForAll } from "../../../lib/shareTheme";
import { fetchFestivals } from "../../../lib/siteTheme";
import { CARD_HEIGHT, CARD_WIDTH, sectionImagePath } from "../../../lib/socialCard";
import { seriesCovers } from "../../../components/series/seriesCovers";
import { TopicPhone } from "../../../components/topic/TopicPhone";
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
    corpus: { posts, topics, series },
  };
}

type Loaded = NonNullable<Awaited<ReturnType<typeof loadTopic>>>;

/** The same topic for a phone's page, which lists posts with their drawings. */
function forPhone({ rail, topic, posts: own, tags, path, series: ownSeries, corpus: { posts, topics, series } }: Loaded) {
  const drawn = withDefaultCovers(posts, topics);
  const bySlug = new Map(drawn.map((post) => [post.slug, post]));
  const pick = (listed: { slug: string }[]) => listed.flatMap(({ slug }) => bySlug.get(slug) ?? []);
  const ranked = rankTopics(topicCards(posts, series, rail, "posts"), posts, new Date());
  const inTopic = series.filter(({ slug }) => ownSeries.some((entry) => entry.slug === slug));
  return { topic: ranked.find(({ key }) => key === topic.key)!, ranked, topics, posts: pick(own), path: pick(path), tags, series: inTopic, covers: seriesCovers(inTopic, drawn) };
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { topic } = await params;
  const [loaded, festivals] = await Promise.all([loadTopic(topic), fetchFestivals()]);
  if (!loaded) return {};
  const { key, label, description } = loaded.topic;
  const summary = description || `Articles on ${label}.`;
  const image = {
    url: sectionImagePath(`topic/${encodeURIComponent(key)}`, [label, loaded.topic.color], worldForAll(festivals)),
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

/** One topic: where to start, its series and its newest posts, for a phone and for a larger screen. */
export default timed(async function TopicPage({ params }: Params) {
  const { topic } = await params;
  const loaded = await loadTopic(topic);
  if (!loaded) notFound();
  const { corpus: _, ...desktop } = loaded;
  return (
    <>
      <TopicPhone {...forPhone(loaded)} />
      <TopicView {...desktop} />
    </>
  );
});
