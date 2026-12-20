import type { PostItem } from "../../lib/api";
import { featuredRow, newestFirst, topicCounts, type LeadStats } from "../../lib/home";
import { postTags } from "../../lib/metadata";
import type { SeriesRecord } from "../../lib/series";
import type { Topic } from "../../lib/topic";
import { ContinueStrip } from "./ContinueStrip";
import { Featured } from "./Featured";
import { HomeEmpty } from "./HomeEmpty";
import { HomeIntro } from "./HomeIntro";
import { LatestPosts } from "./LatestPosts";
import { Marquee } from "./Marquee";
import { HomeRail } from "./HomeRail";
import { MostRead } from "./MostRead";
import type { PopularPost } from "../../lib/popular";
import { SectionHead } from "./SectionHead";
import { SeriesCards } from "./SeriesCards";
import { TopicCards } from "./TopicCards";
import { lookOf, topicLooks } from "./topics";
import { YearGlance } from "./YearGlance";

const SERIES_SHOWN = 3;

/** The Home page (docs/redesign Main board). */
export function HomePage({
  tagline,
  leadHtml,
  posts,
  featuredOrder,
  series,
  topics,
  leadStats,
  popular,
  now,
}: {
  tagline: string;
  /** The intro paragraph: the rendered body of the `home` page. */
  leadHtml: string | null;
  posts: PostItem[];
  /** Slugs the owner features, lead first (Settings → Featured). */
  featuredOrder: string[];
  series: SeriesRecord[];
  topics: Topic[];
  leadStats: LeadStats | null;
  /** The month's most-read posts, from real visits; empty hides the section. */
  popular: PopularPost[];
  now: Date;
}) {
  const featured = featuredRow(posts, featuredOrder);
  if (!featured) {
    return (
      <div className="k-page">
        <div className="k-wrap lg">
          <HomeEmpty tagline={tagline} />
        </div>
      </div>
    );
  }

  const looks = topicLooks(topics);
  const counts = topicCounts(posts);
  const tagCount = new Set(posts.flatMap((p) => postTags(p.metadata))).size;
  const sorted = newestFirst(posts);
  const continuePosts = posts.map((p) => ({ slug: p.slug, title: p.title, readingMin: p.reading_min, color: lookOf(p, looks).color }));

  return (
    <div className="k-page">
      <div className="k-wrap lg hm-wrap">
        <HomeIntro tagline={tagline} leadHtml={leadHtml} posts={posts} series={series} now={now} />
        <Featured
          lead={featured.lead}
          side={featured.side}
          series={series}
          looks={looks}
          stats={leadStats}
          rail={<HomeRail posts={continuePosts} series={series} popular={popular} />}
        />
        <ContinueStrip posts={continuePosts} series={series} />
        <LatestPosts posts={posts} topics={counts} looks={looks} now={now} />
        <MostRead popular={popular} posts={posts} looks={looks} postCount={posts.length} now={now} />
        {series.length > 0 && (
          <section className="hm-sec hm-series">
            <SectionHead title="Series" href="/series" link={`All ${series.length} →`} />
            <SeriesCards series={series.slice(0, SERIES_SHOWN)} />
          </section>
        )}
        {counts.length > 0 && <TopicCards posts={posts} topics={counts} looks={looks} tagCount={tagCount} />}
        <YearGlance posts={posts} year={now.getUTCFullYear()} />
      </div>
      <Marquee posts={sorted.slice(0, 10)} looks={looks} />
    </div>
  );
}
