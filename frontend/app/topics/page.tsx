import { redirect } from "next/navigation";
import { Suspense } from "react";
import type { Metadata } from "next";
import { getPosts } from "../../lib/api";
import { fetchSeriesList } from "../../lib/series";
import { withDefaultCovers } from "../../lib/cover/defaults";
import { fetchPopular } from "../../lib/popular";
import { fetchTagDescriptions, fetchTopics } from "../../lib/topic";
import { buildTopicRail, parseTopicSort, rankTopics, tagQuery, topicCards, topicForTag } from "../../lib/topicPage";
import { ArticlePages } from "../../components/writing/ArticlePages";
import TopicIndex from "../../components/topic/TopicIndex";
import { timed } from "../../lib/speed/timed";

export const dynamic = "force-dynamic";

type SearchParams = Promise<{ tag?: string | string[]; sort?: string | string[] }>;

export const metadata: Metadata = { title: "Topics", description: "Every topic, with what it holds and where to start." };

/**
 * Every topic on one page (board 51). An old `/tags/{tag}` link arrives here as `?tag=` and lands on the topic with the
 * most posts carrying that tag, with that tag selected. With no topic at all there is nothing to list, so it goes to Articles.
 */
export default timed(async function TopicsIndex({ searchParams }: { searchParams: SearchParams }) {
  const { tag, sort } = await searchParams;
  const requested = (Array.isArray(tag) ? tag[0] : tag)?.toLowerCase();
  const [posts, topics, series, popular, tagNotes] = await Promise.all([getPosts(), fetchTopics(), fetchSeriesList(), fetchPopular(30, 3), fetchTagDescriptions()]);
  const rail = buildTopicRail(posts, topics);
  const tagged = requested ? topicForTag(rail, posts, requested) : null;
  if (tagged && requested) redirect(`/topics/${tagged}${tagQuery([requested])}`);
  if (rail.length === 0) redirect("/writing");
  const order = parseTopicSort(sort);
  const ranked = rankTopics(topicCards(posts, series, rail, order), posts, new Date());
  return (
    <>
      {/* On a phone the topics are one of the pages of Articles, whose filters live in the address. */}
      <Suspense>
        <ArticlePages posts={withDefaultCovers(posts, topics)} topics={topics} ranked={ranked} series={series} popular={popular} tagNotes={tagNotes} />
      </Suspense>
      <TopicIndex topics={ranked} sort={order} postCount={posts.length} seriesCount={series.length} />
    </>
  );
});
