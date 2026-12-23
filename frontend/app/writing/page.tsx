import type { Metadata } from "next";
import { Suspense } from "react";
import { getPosts } from "../../lib/api";
import { withDefaultCovers } from "../../lib/cover/defaults";
import { fetchFeatured } from "../../lib/featured";
import { fetchPopular } from "../../lib/popular";
import { fetchSeriesList } from "../../lib/series";
import { fetchTagDescriptions, fetchTopics } from "../../lib/topic";
import { buildTopicRail, rankTopics, topicCards } from "../../lib/topicPage";
import WritingPage from "../../components/writing/WritingPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Articles",
  description: "Every post, by topic and series: as a list, a grid or a timeline.",
};

export default async function Writing() {
  const [posts, topics, series, popular, featured, tagNotes] = await Promise.all([
    getPosts(),
    fetchTopics(),
    fetchSeriesList(),
    fetchPopular(30, 3),
    fetchFeatured(),
    fetchTagDescriptions(),
  ]);
  const ranked = rankTopics(topicCards(posts, series, buildTopicRail(posts, topics), "posts"), posts, new Date());
  return (
    // The filters live in the address, which a client component reads during render.
    <Suspense>
      <WritingPage posts={withDefaultCovers(posts, topics)} topics={topics} series={series} popular={popular} ranked={ranked} featured={featured} tagNotes={tagNotes} />
    </Suspense>
  );
}
