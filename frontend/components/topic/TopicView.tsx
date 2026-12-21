"use client";

import { useEffect, useState, type CSSProperties } from "react";
import Link from "next/link";
import { postPath } from "../../lib/cmsPages";
import { HeaderPlace } from "../header/HeaderPlace";
import { READ_PERCENT, useReadHistory, type ReadHistory } from "../../lib/readHistory";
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
import TopicChip from "../ui/TopicChip";
import TopicNeighbourhood from "./TopicNeighbourhood";

type ReadState = "read" | "started" | "unread";

function readState(history: ReadHistory, slug: string): ReadState {
  const percent = history[slug]?.percent ?? 0;
  if (percent >= READ_PERCENT) return "read";
  return percent > 0 ? "started" : "unread";
}

const LATEST_SHOWN = 5;
const TAGS_SHOWN = 14;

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
  const others = rail.filter((entry) => entry.key !== topic.key);
  const writingHref = `/writing?topic=${encodeURIComponent(topic.key)}`;

  return (
    <div className="ly-page" style={{ "--c": topic.color } as CSSProperties}>
      <HeaderPlace tab="Topics" here={topic.label} />

      <section className="hero-pn topic-hero">
        <div className="ly-crumb">
          <Link href="/topics">Topics</Link>
          <i>/</i>
          <span>{topic.label}</span>
        </div>
        <h1 className="h-hero">
          <em className="rgb">{topic.label}.</em>
        </h1>
        {topic.description && <p className="k-lede">{topic.description}</p>}
        <div className="topic-hero-acts">
          {next ? (
            <Link className="k-btn go" href={postPath(next.slug)}>
              <span className="k-btn-label">{readCount > 0 ? "Continue" : "Start"} with {next.title}</span>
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

      {others.length > 0 && (
        <nav className="k-kbar topic-switch" aria-label="Other topics">
          <span className="lab">Topics</span>
          <div className="k-chips">
            {others.map((entry) => (
              <TopicChip key={entry.key} label={entry.label} color={entry.color} count={entry.count} href={`/topics/${entry.key}`} />
            ))}
          </div>
        </nav>
      )}

      <div className="topic-lay">
        <div className="ly-cp">
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Reading path</span><span className="topic-cap">{path.length} to start</span></h5>
            <ol className="topic-path">
              {path.map((post, index) => {
                const state = readState(history, post.slug);
                const cls = state === "read" ? "topic-step done" : post.slug === next?.slug ? "topic-step cur" : "topic-step";
                return (
                  <li key={post.slug}>
                    <Link className={cls} href={postPath(post.slug)}>
                      <span className="topic-no">{index + 1}</span>
                      <span className="topic-step-body">
                        <b>{post.title}</b>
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
            <section>
              <h5 className="k-sech topic-sech"><span>Series in {topic.label}</span></h5>
              <div className="topic-series">
                {series.map((entry) => {
                  const read = entry.slugs.filter((slug) => readState(history, slug) === "read").length;
                  const width = entry.slugs.length === 0 ? 0 : Math.round((read / entry.slugs.length) * 100);
                  return (
                    <Link key={entry.slug} className="ly-it topic-serie" href={`/series/${entry.slug}`} style={{ "--c": "var(--vio)", "--w": `${width}%` } as CSSProperties}>
                      <div className="ly-itt">
                        <h5>{entry.name}</h5>
                        <span>{read}/{entry.slugs.length}</span>
                      </div>
                      <span className="ly-itb"></span>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          <div className="topic-two">
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Most read</span></h5>
              {popular.length > 0 ? (
                <div className="topic-rows">
                  {popular.map((post) => (
                    <Link key={post.slug} className="k-frow" href={postPath(post.slug)}>
                      <span><span className="wri-tl-t">{listedTitle(post.title, post.slug, series)}</span></span>
                      <span>{post.readingMin} min</span>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="topic-cap">Nothing has been read here this month yet.</p>
              )}
            </section>
            <section className="ly-pn">
              <h5 className="ly-pnh">
                <span>Latest</span>
                {posts.length > LATEST_SHOWN && <Link href={writingHref}>All {posts.length}</Link>}
              </h5>
              <div className="topic-rows">
                {posts.slice(0, LATEST_SHOWN).map((post) => (
                  <Link key={post.slug} className="k-frow" href={postPath(post.slug)}>
                    <span>
                      <span className="num topic-date">{shortDate(post.date)}</span>
                      <span className="wri-tl-t">{listedTitle(post.title, post.slug, series)}</span>
                    </span>
                    <span>{post.readingMin} min</span>
                  </Link>
                ))}
              </div>
            </section>
          </div>
        </div>

        <aside className="topic-side">
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Neighbourhood</span></h5>
            <TopicNeighbourhood topic={topic} related={related} />
            {related.length > 0 && (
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
            )}
          </section>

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

          {tags.length > 0 && (
            <section className="ly-pn">
              <h5 className="ly-pnh"><span>Tags</span></h5>
              <div className="k-chips">
                {tags.slice(0, TAGS_SHOWN).map(({ tag, count }) => (
                  <Link key={tag} className="k-chip sm" href={`${writingHref}&tag=${encodeURIComponent(tag)}`}>
                    #{tag} <em>{count}</em>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Follow {topic.label}</span></h5>
            <div className="topic-follow">
              <Link className="k-btn go xs" href="/#subscribe">Email</Link>
              {topicFeeds && (
                <>
                  <a className="k-btn xs" href={`/topics/${topic.key}.xml`}>{topic.key}.xml</a>
                  <a className="k-btn xs" href={`/topics/${topic.key}.json`}>{topic.key}.json</a>
                </>
              )}
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
