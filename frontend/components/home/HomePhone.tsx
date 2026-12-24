"use client";

import Link from "next/link";
import { Fragment, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import type { PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { displayTitle } from "../../lib/displayTitle";
import { splitTagline } from "../../lib/footer";
import { newestFirst, type TopicCount } from "../../lib/home";
import type { HomeSectionKey } from "../../lib/homeLayout";
import { continueItems, minutesLeft } from "../../lib/homeProgress";
import { glyphCaption, postGlyph } from "../../lib/metadata";
import { resumeReading } from "../../lib/resumeReading";
import { unfinished, useReadHistory } from "../../lib/readHistory";
import type { SeriesRecord } from "../../lib/series";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import type { RankedTopic } from "../../lib/topicPage";
import { readViewMode, writeViewMode, type ViewMode } from "../../lib/viewMode";
import { PostCover } from "../cover/PostCover";
import { Deck } from "../phone/Deck";
import { PartHead } from "../phone/PageHead";
import { PostCard, PostRow, type PhonePost } from "../phone/PostParts";
import { SeriesCard } from "../phone/SeriesParts";
import { usePhonePosts } from "../phone/usePhonePosts";
import TopicStack from "../topic/TopicStack";
import IconButton from "../ui/IconButton";
import NumberReels from "../ui/NumberReels";
import ScrollStrip from "../ui/ScrollStrip";
import TopicChip from "../ui/TopicChip";
import TopicPill from "../ui/TopicPill";
import { plural } from "../../lib/plural";
import { twoDigits } from "../../lib/dates";
import FillBar from "../ui/FillBar";

const LATEST_SHOWN = 6;

const colour = (post: PostItem) => ({ "--c": topicColor(deriveTopic(post.metadata)) }) as CSSProperties;

/**
 * Home on a phone (Refresh board 55): the headline, where this reader stopped, the owner's picks as a deck, the newest posts, the
 * series as a deck, the topics' stack and the year. The sections and their order are the owner's (Settings → Home); Most read has a
 * page of its own in Articles.
 */
export function HomePhone({
  tagline,
  since,
  featured,
  posts,
  counts,
  latestAs,
  series,
  seriesShown,
  covers,
  topics,
  ranked,
  year,
  sections,
}: {
  tagline: string;
  since: string | null;
  featured: PostItem[];
  posts: PostItem[];
  counts: TopicCount[];
  /** How Latest is drawn for a reader who has not picked cards or a list. */
  latestAs: ViewMode;
  series: SeriesRecord[];
  /** How many of them the deck holds; `covers` has theirs. */
  seriesShown: number;
  covers: Record<string, ReactNode>;
  topics: Topic[];
  ranked: RankedTopic[];
  year: { name: number; posts: number; weeks: number[] };
  sections: HomeSectionKey[];
}) {
  const { nameOf, describe } = usePhonePosts(posts, topics);
  const { lead, last } = splitTagline(tagline);

  const drawn: Partial<Record<HomeSectionKey, ReactNode>> = {
    hero: (
      <>
        {/* Empty, and open only while a festival is on, whose scene stands in it (lib/festival). */}
        <div className="hp-scene" aria-hidden="true" />
        <div className="hp-hero">
          {since && <p>{since}</p>}
          <h1>
            {lead}
            <em className="rgb">{last}</em>
          </h1>
        </div>
        <Resume posts={posts} series={series} />
        <Picks items={featured.map(describe)} />
      </>
    ),
    latest: <Latest posts={posts} counts={counts} nameOf={nameOf} describe={describe} startAs={latestAs} />,
    series: series.length > 0 && (
      <>
        <PartHead aside={<Link href="/series">All {series.length} →</Link>}>Series</PartHead>
        <Deck label="Series">
          {series.slice(0, seriesShown).map((entry) => (
            <SeriesCard key={entry.slug} series={entry} cover={covers[entry.slug]} />
          ))}
        </Deck>
      </>
    ),
    topics: ranked.length > 0 && (
      <>
        <PartHead aside={<Link href="/topics">{plural(counts.length, "topic")} →</Link>}>Topics</PartHead>
        <TopicStack topics={ranked} />
      </>
    ),
    month: (
      <Link className="pa-box hp-year" href="/writing?view=timeline">
        <span>{year.name} at a glance</span>
        <b>{plural(year.posts, "post")}</b>
        <span aria-hidden="true">
          {year.weeks.map((strength, week) => (
            <i key={week} style={{ "--h": strength / 100 } as CSSProperties} />
          ))}
        </span>
      </Link>
    ),
  };

  return (
    <div className="hp">
      {sections.map((key) => (
        <Fragment key={key}>{drawn[key]}</Fragment>
      ))}
    </div>
  );
}

/** Where this reader stopped: how far in, large on the post's own drawing. The history is the browser's, so it appears once it is read. */
function Resume({ posts, series }: { posts: PostItem[]; series: SeriesRecord[] }) {
  const history = useReadHistory();
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const started = unfinished(history).filter(({ slug }) => bySlug.has(slug));
  const [item] = continueItems(started, series, (slug) => history[slug]?.percent ?? null, 1);
  const post = item && bySlug.get(item.slug);
  const target = !item ? 0 : item.kind === "post" ? Math.round(item.percent) : item.part;
  // The reels mount at zero and roll to the reader's place.
  const [shown, setShown] = useState(0);
  useEffect(() => setShown(target), [target]);
  if (!item || !post) return null;

  const isPost = item.kind === "post";
  const said = isPost ? `${target}% read` : `Part ${item.part} of ${item.total} in ${item.seriesName}`;
  return (
    <Link className="hp-resume" href={postPath(post.slug)} onNavigate={() => resumeReading(post.slug)} style={colour(post)} aria-label={`Go on reading ${displayTitle(post.title)}, ${said}`}>
      <span className="pa-cv">
        <PostCover metadata={post.metadata} />
        <span className="hp-far">
          <NumberReels value={shown} />
          <small>{isPost ? "%" : `/${item.total}`}</small>
        </span>
      </span>
      <span className="pa-under">
        {!isPost && <span className="pa-topic">Next in {item.seriesName}</span>}
        <b data-vt-title>{displayTitle(post.title)}</b>
        <FillBar fraction={isPost ? item.percent / 100 : (item.part - 1) / item.total} />
        <span className="pa-foot">
          <span>{isPost ? `${minutesLeft(post.reading_min, item.percent)} min left` : `${post.reading_min} min`}</span>
          <b>{isPost ? "Resume" : "Start"} →</b>
        </span>
      </span>
    </Link>
  );
}

/** The owner's picks, numbered, one to a swipe. */
function Picks({ items }: { items: PhonePost[] }) {
  const [front, setFront] = useState(0);
  return (
    <>
      <PartHead aside={items.length > 1 && <span>{`${front + 1} of ${items.length}`}</span>}>Featured</PartHead>
      <Deck label="Featured" onShow={setFront}>
        {items.map(({ post, topic }, index) => (
          <Link key={post.slug} className="hp-pick" href={postPath(post.slug)} data-vt-series={post.series?.name} style={colour(post)}>
            <span className="pa-cv">
              <PostCover metadata={post.metadata} caption={glyphCaption(postGlyph(post.metadata))} />
              <span className="hp-no" aria-hidden="true">
                {twoDigits(index + 1)}
              </span>
            </span>
            <span className="pa-under">
              <span className="hp-facts">
                {topic && <TopicPill label={topic.label} color={topic.color} />}
                <span>{post.reading_min} min</span>
              </span>
              <b data-vt-title>{displayTitle(post.title)}</b>
              {post.summary && <span className="pa-sum">{post.summary}</span>}
              <span className="k-btn go">Read the post</span>
            </span>
          </Link>
        ))}
      </Deck>
    </>
  );
}

const CARDS_ICON = "M3 3.300h4v4H3zM9 3.300h4v4H9zM3 9h4v4H3zM9 9h4v4H9z";
const LIST_ICON = "M3 4.300h10M3 8h10M3 11.700h10";

/** The newest posts of every topic or of one, as cards or as a list. */
function Latest({ posts, counts, nameOf, describe, startAs }: { posts: PostItem[]; counts: TopicCount[]; nameOf: (key: string) => string; describe: (post: PostItem) => PhonePost; startAs: ViewMode }) {
  const [topic, setTopic] = useState<string | null>(null);
  const [view, setView] = useState<ViewMode>(startAs);
  useEffect(() => setView(readViewMode("home", startAs)), [startAs]);
  const shown = newestFirst(topic ? posts.filter((post) => deriveTopic(post.metadata) === topic) : posts).slice(0, LATEST_SHOWN);
  const other: ViewMode = view === "grid" ? "list" : "grid";
  const turn = () => {
    setView(other);
    writeViewMode("home", other);
  };

  return (
    <>
      <PartHead
        aside={
          <IconButton label={other === "list" ? "Show as a list" : "Show as cards"} onClick={turn}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d={other === "list" ? LIST_ICON : CARDS_ICON} />
            </svg>
          </IconButton>
        }
      >
        Latest
      </PartHead>
      <ScrollStrip label="Topic" selected={topic} className="hp-chips">
        <TopicChip label="All" color="var(--fg)" count={posts.length} selected={topic === null} onClick={() => setTopic(null)} />
        {counts.map(({ key, count }) => (
          <TopicChip key={key} label={nameOf(key)} color={topicColor(key)} count={count} selected={topic === key} onClick={() => setTopic(key)} />
        ))}
      </ScrollStrip>
      <div className="hp-latest" data-view={view}>
        {shown.map((post) => (view === "grid" ? <PostCard key={post.slug} item={describe(post)} /> : <PostRow key={post.slug} item={describe(post)} topicSaid={topic !== null} />))}
      </div>
      <Link className="pa-all" href={topic ? `/writing?topic=${encodeURIComponent(topic)}` : "/writing"}>
        {topic ? `All in ${nameOf(topic)}` : `All ${plural(posts.length, "post")}`} →
      </Link>
    </>
  );
}
