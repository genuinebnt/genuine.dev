"use client";

import type { CSSProperties } from "react";
import { topicSuggestions } from "../../lib/search/suggestSources";
import { Typeahead } from "../ui/Typeahead";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { postPath } from "../../lib/cmsPages";
import { HeaderPlace } from "../header/HeaderPlace";
import { READ_PERCENT, useReadHistory, type ReadHistory } from "../../lib/readHistory";
import {
  filterRail,
  postsWithEveryTag,
  selectedTags,
  shortDate,
  tagQuery,
  type TagCount,
  type TopicPost,
  type TopicRailEntry,
  type TopicSeries,
} from "../../lib/topicPage";

type ReadState = "read" | "started" | "unread";

function readState(history: ReadHistory, slug: string): ReadState {
  const percent = history[slug]?.percent ?? 0;
  if (percent >= READ_PERCENT) return "read";
  return percent > 0 ? "started" : "unread";
}

const STATUS_CLASS: Record<ReadState, string> = { read: "st y", started: "st h", unread: "st" };

type Props = {
  rail: TopicRailEntry[];
  topic: TopicRailEntry;
  posts: TopicPost[];
  tags: TagCount[];
  path: TopicPost[];
  series: TopicSeries[];
};

/** The Topic board: rail of topics, hero and stats, tag filters over the post table, then start-here, series and feeds. */
export default function TopicView({ rail, topic, posts, tags, path, series }: Props) {
  // Empty on the server and the first render, so the markup matches before hydration.
  const history = useReadHistory();
  const searchParams = useSearchParams();
  const selected = selectedTags(searchParams.getAll("tag"), tags);
  const shown = postsWithEveryTag(posts, selected);
  const readCount = posts.filter((post) => readState(history, post.slug) === "read").length;

  // The selection lives in the URL so a filtered topic can be linked; replaceState
  // updates `useSearchParams` without a server round trip.
  const setSelection = (next: string[]) => window.history.replaceState(null, "", `${window.location.pathname}${tagQuery(next)}`);
  const toggleTag = (tag: string) =>
    setSelection(selected.includes(tag) ? selected.filter((t) => t !== tag) : [...selected, tag]);

  return (
    <div className="ly-page" style={{ "--c": topic.color } as CSSProperties}>
      <HeaderPlace tab="Topics" here={topic.label} />
      <div className="ly-lay">
        <TopicRail rail={rail} current={topic.key} history={history} />

        <div className="ly-cp">
          <section className="hero-pn">
            <div className="ly-crumb">
              <Link href="/topics">Topics</Link>
              <i>/</i>
              <span>{topic.label}</span>
            </div>
            <h1 className="h-hero">
              <em className="rgb">{topic.label}.</em>
            </h1>
            {topic.description && <p className="k-lede">{topic.description}</p>}
            <div className="k-strip topic-strip">
              <div><span className="k">Posts</span><span className="v">{posts.length}</span></div>
              <div><span className="k">Series</span><span className="v">{series.length}</span></div>
              <div><span className="k">You&apos;ve read</span><span className="v topic-read">{readCount}</span></div>
              <div><span className="k">Latest</span><span className="v topic-latest">{shortDate(posts[0]?.date ?? null)}</span></div>
            </div>
          </section>

          <div className="k-kbar topic-tags">
            <span className="lab">Tags</span>
            <div className="k-chips">
              {tags.map(({ tag, count }) => {
                const on = selected.includes(tag);
                return (
                  <button
                    key={tag}
                    type="button"
                    className={on ? "k-chip sm on" : "k-chip sm"}
                    aria-pressed={on}
                    onClick={() => toggleTag(tag)}
                  >
                    #{tag} <em>{count}</em>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="k-tbl k-stag topic-posts">
            <div className="k-tr th">
              <span></span>
              <span>Date</span>
              <span>Post</span>
              <span>Tags</span>
              <span className="topic-right">Read</span>
            </div>
            {shown.map((post, index) => (
              <Link key={post.slug} className="k-tr" href={postPath(post.slug)} style={{ "--i": index } as CSSProperties}>
                <span className={STATUS_CLASS[readState(history, post.slug)]}></span>
                <span className="num">{shortDate(post.date)}</span>
                <span className="pt">
                  {post.title}
                  {post.summary && <small>{post.summary}</small>}
                </span>
                <span className="tags">{post.tags.map((tag) => `#${tag}`).join(" ")}</span>
                <span className="best">{post.readingMin} min</span>
              </Link>
            ))}
            {shown.length === 0 && (
              <div className="k-empty topic-none">
                <h4>No {topic.label} post has every selected tag</h4>
                <button className="k-btn" type="button" onClick={() => setSelection([])}>
                  Clear tags
                </button>
              </div>
            )}
          </div>
        </div>

        <aside className="ly-rp">
          <StartHere path={path} history={history} />
          {series.length > 0 && <SeriesPanel label={topic.label} series={series} history={history} />}
          <section className="ly-pn">
            <h5 className="ly-pnh"><span>Follow {topic.label}</span></h5>
            <div className="topic-follow">
              <Link className="k-btn go xs" href="/#subscribe">Email</Link>
              <a className="k-btn xs" href={`/topics/${topic.key}.xml`}>{topic.key}.xml</a>
              <a className="k-btn xs" href={`/topics/${topic.key}.json`}>{topic.key}.json</a>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}

function TopicRail({ rail, current, history }: { rail: TopicRailEntry[]; current: string; history: ReadHistory }) {
  const [query, setQuery] = useState("");
  const shown = useMemo(() => filterRail(rail, query), [rail, query]);
  const suggestions = useMemo(() => topicSuggestions(rail), [rail]);
  return (
    <aside className="ly-lp rail" aria-label="Topics">
      <div className="rail-head">
        <div className="rail-h">Topics</div>
        <Typeahead
          className="rail-in"
          placeholder="Filter topics and tags…"
          aria-label="Filter topics"
          value={query}
          onChange={setQuery}
          items={suggestions}
          recentScope="topics"
        />
      </div>
      <div className="rail-list">
        <div className="rail-g">
          <div className="rail-gh"><span>Topics</span><span>{shown.length}</span></div>
          {shown.map((entry, index) => (
            <Link
              key={entry.key}
              href={`/topics/${entry.key}`}
              className={entry.key === current ? "rail-row on" : "rail-row"}
              aria-current={entry.key === current ? "page" : undefined}
              style={{ "--c": entry.color, "--w": `${entry.share}%`, "--i": index } as CSSProperties}
            >
              <span className="rail-top">
                <span className="rail-t">{entry.label}</span>
                <span className="rail-m">{entry.count}</span>
              </span>
              <span className="rail-bar"><u></u></span>
              <span className="rail-why">{entry.description}</span>
              <span className="rail-tags">
                {entry.topTag && <span className="rail-tp">#{entry.topTag}</span>}
                <span className="rail-k">{entry.slugs.filter((slug) => readState(history, slug) === "read").length} read</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
    </aside>
  );
}

function StartHere({ path, history }: { path: TopicPost[]; history: ReadHistory }) {
  const next = path.find((post) => readState(history, post.slug) !== "read")?.slug;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh"><span>Start here</span></h5>
      <ol className="ly-path">
        {path.map((post) => {
          const read = readState(history, post.slug) === "read";
          const cls = read ? "ly-ps done" : post.slug === next ? "ly-ps cur" : "ly-ps";
          return (
            <li key={post.slug}>
              <Link className={cls} href={postPath(post.slug)}>
                <i></i>
                <div>
                  <b>{post.title}</b>
                  <span>{post.readingMin} min{read ? " · read" : ""}</span>
                </div>
                {post.slug === next && <em>next</em>}
              </Link>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function SeriesPanel({ label, series, history }: { label: string; series: TopicSeries[]; history: ReadHistory }) {
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh"><span>Series in {label}</span></h5>
      <div className="ly-cards">
        {series.map((s) => {
          const read = s.slugs.filter((slug) => readState(history, slug) === "read").length;
          const width = s.slugs.length === 0 ? 0 : Math.round((read / s.slugs.length) * 100);
          return (
            <Link
              key={s.slug}
              className="ly-it"
              href={`/series/${s.slug}`}
              style={{ "--c": "var(--vio)", "--w": `${width}%` } as CSSProperties}
            >
              <div className="ly-itt">
                <h5>{s.name}</h5>
                <span>{read}/{s.slugs.length}</span>
              </div>
              <span className="ly-itb"></span>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
