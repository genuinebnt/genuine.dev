import type { Metadata } from "next";
import { Suspense } from "react";
import { getPosts } from "../../lib/api";
import { fetchFeatured } from "../../lib/featured";
import { fetchPopular } from "../../lib/popular";
import { fetchTopics } from "../../lib/topic";
import WritingPage from "../../components/writing/WritingPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Articles",
  description: "Every post, by topic and series: as a list, a grid or a timeline.",
};

export default async function Writing() {
  const [posts, topics, popular, featured] = await Promise.all([
    getPosts(),
    fetchTopics(),
    fetchPopular(30, 3),
    fetchFeatured(),
  ]);
  return (
    // The filters live in the address, which a client component reads during render.
    <Suspense>
      <WritingPage posts={posts} topics={topics} popular={popular} featured={featured} />
    </Suspense>
  );
}
