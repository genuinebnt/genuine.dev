"use client";

import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { FestivalLayer } from "../FestivalLayer";
import { displayTitle } from "../../lib/displayTitle";
import { postPath } from "../../lib/cmsPages";
import { HeaderPlace } from "../header/HeaderPlace";
import { READ_PERCENT, useReadHistory, type ReadHistory } from "../../lib/readHistory";
import { FOLLOW_EMAIL_HREF } from "../../lib/navigation";
import {
  agoLabel,
  formatMinutes,
  listedTitle,
  shortDate,
  stripContext,
  type RelatedTopic,
  type TagCount,
  type TopicFacts,
  type TopicPost,
  type TopicRailEntry,
  type TopicSeries,
} from "../../lib/topicPage";
import SeenGlyph, { type SeenState } from "../ui/SeenGlyph";
import ScrollStrip from "../ui/ScrollStrip";
import TopicChip from "../ui/TopicChip";
import SeriesTracks from "./SeriesTracks";
import TopicNeighbourhood from "./TopicNeighbourhood";
import TopicTags from "./TopicTags";
import { twoDigits } from "../../lib/dates";

function readState(history: ReadHistory, slug: string): SeenState {
  const percent = history[slug]?.percent ?? 0;
  if (percent >= READ_PERCENT) return "read";
  return percent > 0 ? "started" : "none";
}

const LATEST_SHOWN = 5;

/** What the pointer is on: a tag, whose posts stay while the others fade, or a post, whose tags light up. */
type Pointed = { tag: string } | { tags: string[] } | null;

type Props = {
  rail: TopicRailEntry[];
  topic: TopicRailEntry;
  posts: TopicPost[];
  tags: TagCount[];
  path: TopicPost[];
  series: TopicSeries[];
  related: RelatedTopic[];
  popular: TopicPost[];
  facts: TopicFacts;
  /** The owner's feed switch: with it off the topic's feed does not exist, so the follow buttons leave it out. */
  topicFeeds: boolean;
};

/**
 * One topic as a curated landing page: where to start, the series inside it, how it
 * connects to other topics, what readers return to, and the latest. The exhaustive,
 * filterable list of posts lives on Articles; this page links there instead of repeating it.
 */
export default function TopicView({ rail, topic, posts, tags, path, series, related, popular, facts, topicFeeds }: Props) {
  // Empty on the server and the first render, so the markup matches before hydration.
  const history = useReadHistory();
  const readCount = posts.filter((post) => readState(history, post.slug) === "read").length;
  const next = path.find((post) => readState(history, post.slug) !== "read");
  const strip = stripContext(
    posts,
    series,
    new Set(posts.filter((post) => readState(history, post.slug) === "read").map((post) => post.slug)),
    new Set(posts.filter((post) => readState(history, post.slug) === "started").map((post) => post.slug)),
  );
  // "7 weeks ago" depends on today, so it is worked out after mount and the server markup stays the same.
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);
  const latestAgo = today && posts[0]?.date ? agoLabel(posts[0].date, today) : null;
  const [pointed, setPointed] = useState<Pointed>(null);
  const isFaded = (postTags: string[]) => pointed !== null && "tag" in pointed && !postTags.includes(pointed.tag);
  const pointAtPost = (postTags: string[] | null) => setPointed(postTags && { tags: postTags });
  const hoverPost = (post: TopicPost) => ({
    "data-faded": isFaded(post.tags) || undefined,
    onPointerEnter: (event: PointerEvent) => event.pointerType === "mouse" && pointAtPost(post.tags),
    onPointerLeave: () => pointAtPost(null),
  });
  const writingHref = `/writing?topic=${encodeURIComponent(topic.key)}`;

  return (
    <div className="ly-page topic-page" style={{ "--c": topic.color } as CSSProperties}>
      <HeaderPlace tab="Topics" here={topic.label} />

      <section className="hero-pn topic-hero">
        <div className="ly-crumb">
          <Link href="/topics">Topics</Link>
          <i>/</i>
          <span>{topic.label}</span>
        </div>
        <h1 className="h-hero vt-headline">
          <em className="rgb">{topic.label}.</em>
        </h1>
        {topic.description && <p className="k-lede">{topic.description}</p>}
        <div className="topic-hero-acts">
          {next ? (
            <Link className="k-btn go" href={postPath(next.slug)}>
              <span className="k-btn-label topic-go">
                <span>
                  {readCount > 0 ? "Continue" : "Start"}
                  <span className="wide"> with</span>
                  <span className="narrow"> here</span>
                </span>{" "}
                <span className="what">{displayTitle(next.title)}</span>
              </span>
            </Link>
          ) : (
            <Link className="k-btn go" href={writingHref}>
              Browse all {posts.length}
            </Link>
          )}
          <Link className="k-btn" href={writingHref}>
            All {posts.length} in Articles →
          </Link>
        </div>
        <div className="k-strip topic-strip">
          <div><span className="k">Posts</span><span className="v">{posts.length}</span><span className="s">{strip.inSeries} in series</span></div>
          <div><span className="k">Series</span><span className="v">{series.length}</span><span className="s">{strip.seriesStarted} in progress</span></div>
          <div><span className="k">Reading time</span><span className="v">{formatMinutes(facts.totalMinutes)}</span><span className="s">about {strip.averageMinutes} min each</span></div>
          <div><span className="k">You&apos;ve read</span><span className={readCount > 0 ? "v topic-read" : "v"}>{readCount}</span><span className="s">of {posts.length}</span></div>
          <div><span className="k">Latest</span><span className="v">{shortDate(posts[0]?.date ?? null)}</span><span className="s">{latestAgo ?? "\u00a0"}</span></div>
        </div>
      </section>

      {rail.length > 1 && (
        <nav className="k-kbar topic-switch" aria-label="Topics">
          <span className="lab">Topics</span>
          <ScrollStrip selected={topic.key}>
            {rail.map((entry) => (
              <TopicChip key={entry.key} label={entry.label} color={entry.color} count={entry.count} selected={entry.key === topic.key} href={`/topics/${entry.key}`} />
            ))}
          </ScrollStrip>
        </nav>
      )}

      <div className="topic-lay">
        <div className="ly-cp" data-panel-main>
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Reading path</span><span className="topic-cap">{path.length} to start</span></h5>
            <ol className="topic-path">
              {path.map((post, index) => {
                const state = readState(history, post.slug);
                const cls = state === "read" ? "topic-step done" : post.slug === next?.slug ? "topic-step cur" : "topic-step";
                return (
                  <li key={post.slug}>
                    <Link className={cls} href={postPath(post.slug)} {...hoverPost(post)}>
                      <span className="topic-no">{index + 1}</span>
                      <span className="topic-step-body">
                        <b data-vt-title>{displayTitle(post.title)}</b>
                        {post.summary && <small>{post.summary}</small>}
                        <span className="topic-cap">
                          {post.readingMin} min{state === "read" ? " · read" : state === "started" ? " · in progress" : ""}
                        </span>
                      </span>
                      {post.slug === next?.slug && <em>next</em>}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>

          {series.length > 0 && (
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Series</span><span className="topic-cap">{series.length} in {topic.label}</span></h5>
              <SeriesTracks series={series} stateOf={(slug) => readState(history, slug)} isFaded={isFaded} onPoint={pointAtPost} />
            </section>
          )}

          <div className="topic-two">
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Most read</span><span className="topic-cap">last 30 days</span></h5>
              {popular.length > 0 ? (
                <ol className="topic-posts">
                  {popular.map((post, index) => (
                    <ListedPost key={post.slug} post={post} title={listedTitle(post.title, post.slug, series)} state={readState(history, post.slug)} lead={index === 0} hover={hoverPost(post)}>
                      <span className="topic-posts-rank">{twoDigits(index + 1)}</span>
                    </ListedPost>
                  ))}
                </ol>
              ) : (
                <p className="topic-cap">Nothing has been read here this month yet.</p>
              )}
            </section>
            <section className="ly-pn">
              <h5 className="ly-pnh">
                <span>Latest</span>
                {posts.length > LATEST_SHOWN && <Link href={writingHref}>All {posts.length}</Link>}
              </h5>
              <ol className="topic-posts">
                {posts.slice(0, LATEST_SHOWN).map((post, index) => (
                  <ListedPost key={post.slug} post={post} title={listedTitle(post.title, post.slug, series)} state={readState(history, post.slug)} lead={index === 0} hover={hoverPost(post)}>
                    <DayMark date={post.date} />
                  </ListedPost>
                ))}
              </ol>
            </section>
          </div>
        </div>

        <aside className="topic-side" data-panel="right">
          {tags.length > 0 && (
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Tags</span><span className="topic-cap">{tags.length}</span></h5>
              <TopicTags
                tags={tags}
                hrefOf={(tag) => `${writingHref}&tag=${encodeURIComponent(tag)}`}
                lit={pointed && "tags" in pointed ? pointed.tags : null}
                onPoint={(tag) => setPointed(tag ? { tag } : null)}
              />
            </section>
          )}

          {related.length > 0 && (
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Neighbourhood</span></h5>
              <TopicNeighbourhood topic={topic} related={related} />
              <ul className="topic-related">
                {related.map((entry) => (
                  <li key={entry.key}>
                    <Link href={`/topics/${entry.key}`} style={{ "--c": entry.color } as CSSProperties}>
                      <i className="dot" />
                      <b>{entry.label}</b>
                      <span>{entry.shared.slice(0, 3).map((tag) => `#${tag}`).join(" ")}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {facts.perYear.length > 1 && (
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Articles by year</span></h5>
              <div className="topic-years">
                {facts.perYear.map(({ year, count }) => (
                  <div key={year} data-tip={`${count} in ${year}`}>
                    <i style={{ "--n": Math.round((count / Math.max(...facts.perYear.map((y) => y.count))) * 100) } as CSSProperties} />
                    <span className="topic-cap">{year.slice(2)}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Follow {topic.label}</span></h5>
            <div className="topic-follow">
              <Link className="k-btn go xs" href={FOLLOW_EMAIL_HREF}>Email</Link>
              {topicFeeds && (
                <>
                  <a className="k-btn xs" href={`/topics/${topic.key}.xml`}>{topic.key}.xml</a>
                  <a className="k-btn xs" href={`/topics/${topic.key}.json`}>{topic.key}.json</a>
                </>
              )}
            </div>
          </section>
          <FestivalLayer />
        </aside>
      </div>
    </div>
  );
}

/** A row of Most read or Latest: its rank or day, the title and the reading time. The first row also carries the summary. */
function ListedPost({ post, title, state, lead, hover, children }: { post: TopicPost; title: string; state: SeenState; lead: boolean; hover: object; children: ReactNode }) {
  return (
    <li>
      <Link className={lead ? "topic-posts-row topic-posts-top" : "topic-posts-row"} href={postPath(post.slug)} {...hover}>
        {children}
        <span className="topic-posts-body">
          <b data-vt-title>{title}</b>
          {lead && post.summary && <small>{post.summary}</small>}
        </span>
        <span className="topic-posts-end">
          {state !== "none" && <SeenGlyph state={state} />}
          {post.readingMin} min
        </span>
      </Link>
    </li>
  );
}

/** The day over its month, so the dates of a list stand in one column. */
function DayMark({ date }: { date: string | null }) {
  const [day, month] = shortDate(date).split(" ");
  return (
    <span className="topic-posts-day">
      <b>{day}</b>
      <small>{month}</small>
    </span>
  );
}
