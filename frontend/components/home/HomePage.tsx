import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { PostItem } from "../../lib/api";
import { featuredRow, newestFirst, postsInYear, topicCounts, weeklyDensity, writingSinceLine, type LeadStats } from "../../lib/home";
import { DEFAULT_HOME_LAYOUT, latestView, visibleSections, type HomeLayout } from "../../lib/homeLayout";
import { glyphCaption, postGlyph, postTags } from "../../lib/metadata";
import type { SeriesRecord } from "../../lib/series";
import type { Topic } from "../../lib/topic";
import { buildTopicRail, rankTopics, topicCards } from "../../lib/topicPage";
import { PostCover } from "../cover/PostCover";
import { ContinueStrip } from "./ContinueStrip";
import { Featured } from "./Featured";
import { HomeEmpty } from "./HomeEmpty";
import { HomeIntro } from "./HomeIntro";
import { HomePhone } from "./HomePhone";
import { HomeTopics } from "./HomeTopics";
import { LatestPosts } from "./LatestPosts";
import { Marquee } from "./Marquee";
import { MostReadMonth } from "./MostReadMonth";
import type { PopularPost } from "../../lib/popular";
import { SeriesCards } from "./SeriesCards";
import { seriesCovers } from "../series/seriesCovers";
import { lookOf, topicLooks, type TopicLooks } from "./topics";
import { YearGlance } from "./YearGlance";

const SERIES_SHOWN = 3;
/** The most topics Home shows; the heading links to the Topics page for the rest. */
const TOPICS_SHOWN = 5;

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
  layout = DEFAULT_HOME_LAYOUT,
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
  /** Which sections show and in what order (Settings → Home). */
  layout?: HomeLayout;
  now: Date;
}) {
  const featured = featuredRow(posts, featuredOrder);
  if (!featured) {
    return (
      <div className="k-page">
        <div className="k-wrap">
          <HomeEmpty tagline={tagline} />
        </div>
      </div>
    );
  }

  const looks = topicLooks(topics);
  const counts = topicCounts(posts);
  const tagCount = new Set(posts.flatMap((p) => postTags(p.metadata))).size;
  const sorted = newestFirst(posts);
  const continuePosts = posts.map((p) => {
    const look = lookOf(p, looks);
    return { slug: p.slug, title: p.title, readingMin: p.reading_min, color: look.color, metadata: p.metadata };
  });

  const year = now.getUTCFullYear();
  const rail = buildTopicRail(posts, topics);
  const ranked = rankTopics(topicCards(posts, series, rail.slice(0, TOPICS_SHOWN), "posts"), posts, now);
  const shownSeries = series.slice(0, SERIES_SHOWN);
  const covers = seriesCovers(shownSeries, posts);

  const sections = {
    hero: (
      <>
        <HomeIntro tagline={tagline} leadHtml={leadHtml} posts={posts} series={series} now={now} />
        <Featured
          lead={featured.lead}
          side={featured.side}
          series={series}
          looks={looks}
          stats={leadStats}
        />
        <ContinueStrip posts={continuePosts} series={series} />
      </>
    ),
    latest: <LatestPosts posts={posts} topics={counts} looks={looks} now={now} defaultView={latestView(layout)} />,
    "most-read": <MostReadMonth popular={popular} posts={posts} looks={looks} postCount={posts.length} now={now} />,
    series:
      series.length > 0 ? (
        <section className="k-sec wide">
          <div className="k-sech">
            <span className="t">Series</span>
            <span className="rule" />
            <Link className="c" href="/series">
              all {series.length} →
            </Link>
          </div>
          <SeriesCards series={shownSeries} covers={covers} />
        </section>
      ) : null,
    topics: counts.length > 0 ? <HomeTopics topics={ranked} topicCount={rail.length} tagCount={tagCount} /> : null,
    month: <YearGlance posts={posts} year={year} />,
  };

  return (
    <>
      <HomePhone
        tagline={tagline}
        since={writingSinceLine(posts, now)}
        featured={[featured.lead, ...featured.side]}
        posts={posts}
        counts={counts}
        latestAs={latestView(layout)}
        series={series}
        seriesShown={SERIES_SHOWN}
        covers={covers}
        topics={topics}
        ranked={ranked}
        year={{ name: year, posts: postsInYear(posts, year).length, weeks: weeklyDensity(posts, year) }}
        sections={visibleSections(layout)}
      />
      <div className="k-page">
        <div className="k-wrap hm-wrap">
          {visibleSections(layout).map((key) => (
            <Fragment key={key}>{sections[key]}</Fragment>
          ))}
        </div>
        <Marquee posts={sorted.slice(0, 10)} looks={looks} />
      </div>
    </>
  );
}
