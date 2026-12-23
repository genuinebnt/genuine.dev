import type { Metadata } from "next";
import { Suspense } from "react";
import { FollowPage } from "../../components/follow/FollowPage";
import { getPosts } from "../../lib/api";
import { fetchChangelog } from "../../lib/changelog";
import { feedRows } from "../../lib/feeds";
import { fetchDigestOffer, fetchNewsletterIssues } from "../../lib/newsletter";
import { fetchSeriesList } from "../../lib/series";
import { fetchFeedSettings, fetchSiteFeatures } from "../../lib/siteTheme";
import { fetchTils } from "../../lib/til";
import { fetchTopics } from "../../lib/topic";
import { timed } from "../../lib/speed/timed";

export const metadata: Metadata = { title: "Follow", description: "New posts by email or in a reader app: everything, or only the topics and series you read." };
export const dynamic = "force-dynamic";

export default timed(async function Follow() {
  const [topics, posts, series, settings, features, tils, changes, digest, issues] = await Promise.all([
    fetchTopics(),
    getPosts(),
    fetchSeriesList(),
    fetchFeedSettings(),
    fetchSiteFeatures(),
    fetchTils(),
    fetchChangelog(),
    fetchDigestOffer(),
    fetchNewsletterIssues(),
  ]);
  const summaries = Object.fromEntries(posts.map((post) => [post.slug, post.summary ?? ""]));
  return (
    <Suspense>
      <FollowPage feeds={feedRows(topics, posts, series, settings.topic_feeds, { tils, changes: changes.items })} email={features.newsletter ? { digest, series, issues, summaries } : null} />
    </Suspense>
  );
});
