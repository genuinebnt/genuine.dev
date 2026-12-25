import type { Metadata } from "next";
import { insightsQuery, type AgentInsights } from "../../lib/admin/insights";
import { getPostsOrThrow } from "../../lib/api";
import { ownerAnswer } from "../../lib/auth/ownerOnServer";
import { withDefaultCovers } from "../../lib/cover/defaults";
import { fetchFeatured } from "../../lib/featured";
import { fetchPopular } from "../../lib/popular";
import { fetchSeriesListOrThrow } from "../../lib/series";
import { fetchTagDescriptions, fetchTopics } from "../../lib/topic";
import { buildTopicRail, rankTopics, topicCards } from "../../lib/topicPage";
import WritingPage from "../../components/writing/WritingPage";
import { timed } from "../../lib/speed/timed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Articles",
  description: "Every post, by topic and series: as a list, a grid or a timeline.",
};

export default timed(async function Writing() {
  const [posts, topics, series, popular, featured, tagNotes, ownerInsights] = await Promise.all([
    getPostsOrThrow(),
    fetchTopics(),
    fetchSeriesListOrThrow(),
    fetchPopular(30, 3),
    fetchFeatured(),
    fetchTagDescriptions(),
    ownerAnswer<AgentInsights>(`/api/admin/insights?${insightsQuery("articles")}`),
  ]);
  const ranked = rankTopics(topicCards(posts, series, buildTopicRail(posts, topics), "posts"), posts, new Date());
  return <WritingPage posts={withDefaultCovers(posts, topics)} topics={topics} series={series} popular={popular} ranked={ranked} featured={featured} tagNotes={tagNotes} ownerInsights={ownerInsights ?? undefined} />;
});
