import { getDiscussion, getDoc, getPostsOrThrow, getReactions, LIKE_KIND } from "../lib/api";
import { featuredRow, type LeadStats } from "../lib/home";
import { HomePage } from "../components/home/HomePage";
import { fetchFeatured } from "../lib/featured";
import { withDefaultCovers } from "../lib/cover/defaults";
import { fetchPopular } from "../lib/popular";
import { fetchSeriesListOrThrow } from "../lib/series";
import { fetchSiteProfile } from "../lib/siteProfile";
import { fetchHomeLayout } from "../lib/siteTheme";
import { fetchTopics } from "../lib/topic";
import { timed } from "../lib/speed/timed";

export const dynamic = "force-dynamic";

export default timed(async function Home() {
  const [profile, intro, posts, topics, series, featuredOrder, popular, layout] = await Promise.all([
    fetchSiteProfile(),
    getDoc("pages", "home").catch(() => null),
    getPostsOrThrow(),
    fetchTopics(),
    fetchSeriesListOrThrow(),
    fetchFeatured(),
    fetchPopular(30, 3),
    fetchHomeLayout(),
  ]);
  const lead = featuredRow(posts, featuredOrder)?.lead;
  const leadStats = lead ? await loadLeadStats(lead.slug) : null;

  return (
    <HomePage
      tagline={profile.tagline}
      leadHtml={intro?.body_html ?? null}
      posts={withDefaultCovers(posts, topics)}
      featuredOrder={featuredOrder}
      series={series}
      topics={topics}
      leadStats={leadStats}
      popular={popular}
      layout={layout}
      now={new Date()}
    />
  );
});

/** The lead story's like and comment counts; the line is left out if either can't be read. */
async function loadLeadStats(slug: string): Promise<LeadStats | null> {
  try {
    const [reactions, discussion] = await Promise.all([getReactions(slug, ""), getDiscussion(slug)]);
    return { likes: reactions.counts[LIKE_KIND] ?? 0, comments: discussion.enabled ? (discussion.thread?.total ?? 0) : null };
  } catch {
    return null;
  }
}
