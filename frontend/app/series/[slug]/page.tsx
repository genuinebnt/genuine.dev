import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getPosts } from "../../../lib/api";
import { withDefaultCovers } from "../../../lib/cover/defaults";
import { fetchSeriesListOrThrow } from "../../../lib/series";
import { fetchFeedSettings } from "../../../lib/siteTheme";
import { fetchTopics } from "../../../lib/topic";
import { worldForAll } from "../../../lib/shareTheme";
import { fetchFestivals } from "../../../lib/siteTheme";
import { CARD_HEIGHT, CARD_WIDTH, sectionImagePath } from "../../../lib/socialCard";
import { SeriesPage } from "../../../components/series/SeriesPage";
import { seriesCovers } from "../../../components/series/seriesCovers";
import { topicLabels } from "../../../components/series/topicLabel";
import { timed } from "../../../lib/speed/timed";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { slug } = await params;
  const [list, feeds, festivals] = await Promise.all([fetchSeriesListOrThrow(), fetchFeedSettings(), fetchFestivals()]);
  const series = list.find((s) => s.slug === slug);
  if (!series) return { title: "Series not found" };
  const image = {
    url: sectionImagePath(`series/${encodeURIComponent(slug)}`, [series.name, series.parts.length], worldForAll(festivals)),
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  };
  return {
    title: series.name,
    description: series.description,
    openGraph: { title: series.name, description: series.description, type: "website", images: [image] },
    twitter: { card: "summary_large_image", title: series.name, description: series.description, images: [image.url] },
    alternates: {
      types: feeds.topic_feeds
        ? {
            "application/rss+xml": `/series/${slug}.xml`,
            "application/atom+xml": `/series/${slug}.atom`,
            "application/feed+json": `/series/${slug}.json`,
          }
        : {},
    },
  };
}

export default timed(async function SeriesDetail({ params }: Params) {
  const { slug } = await params;
  const [list, topics, posts] = await Promise.all([fetchSeriesListOrThrow(), fetchTopics(), getPosts()]);
  const current = list.find((s) => s.slug === slug);
  if (!current) notFound();
  const covers = seriesCovers(list, withDefaultCovers(posts, topics));
  return <SeriesPage list={list} current={current} topics={topicLabels(topics)} covers={covers} />;
});
