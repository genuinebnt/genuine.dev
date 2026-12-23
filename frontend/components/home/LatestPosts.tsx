"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { displayTitle } from "../../lib/displayTitle";
import type { PostItem } from "../../lib/api";
import { postPath } from "../../lib/cmsPages";
import { filterPosts, isNewPost, POST_SORTS, shortDate, SORT_LABELS, type PostSort, type TopicCount } from "../../lib/home";
import { glyphCaption, postGlyph } from "../../lib/metadata";
import { READ_PERCENT, useReadHistory } from "../../lib/readHistory";
import { toggleSaved, useSavedPosts } from "../../lib/savedPosts";
import { readViewMode, writeViewMode, type ViewMode } from "../../lib/viewMode";
import { PostCover } from "../cover/PostCover";
import { lookOf, topicStyle, type TopicLooks } from "./topics";
import { Select } from "@/components/ui/Select";
import { Typeahead } from "@/components/ui/Typeahead";
import { postSuggestions } from "@/lib/search/suggestSources";
import { KeyHint } from "../KeyHint";
import StatusLabel from "../ui/StatusLabel";
import SeenGlyph from "../ui/SeenGlyph";
import ScrollStrip from "../ui/ScrollStrip";
import TopicChip from "../ui/TopicChip";
import TopicPill from "../ui/TopicPill";
import { postStatus } from "../../lib/statusLabel";

/** How many posts the section shows before "Show all". */
const SHOWN = 9;

const SaveIcon = () => (
  <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 2.5h8v11l-4-3-4 3z" />
  </svg>
);

/** Latest: filter by text, topic chips, sort, and grid or list, over the newest posts. */
export function LatestPosts({
  posts,
  topics,
  looks,
  now,
  defaultView = "grid",
}: {
  posts: PostItem[];
  topics: TopicCount[];
  looks: TopicLooks;
  now: Date;
  /** What a reader who has not picked list or grid sees (Settings → Home). */
  defaultView?: ViewMode;
}) {
  const [query, setQuery] = useState("");
  const [topic, setTopic] = useState<string | null>(null);
  const [sort, setSort] = useState<PostSort>("newest");
  const [view, setView] = useState<ViewMode>(defaultView);
  const history = useReadHistory();
  const saved = useSavedPosts();

  const filterRef = useRef<HTMLInputElement>(null);
  const suggestions = useMemo(() => postSuggestions(posts), [posts]);

  useEffect(() => setView(readViewMode("home", defaultView)), [defaultView]);

  // `/` is site search everywhere else; here it goes to this filter first, as the board's
  // key hint says. Capture phase, so the global handler sees it already handled.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = target?.closest("input, textarea, select, [contenteditable='true']");
      if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey || typing) return;
      e.preventDefault();
      filterRef.current?.focus();
    }
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, []);

  function changeView(mode: ViewMode) {
    setView(mode);
    writeViewMode("home", mode);
  }

  const matching = filterPosts(posts, { query, topic, sort });
  const shown = matching.slice(0, SHOWN);
  const topicLabel = topic ? (looks[topic]?.label ?? topic) : null;
  const countLine = topicLabel ? `${matching.length} in ${topicLabel}` : `${shown.length} of ${matching.length}`;
  const percentOf = (slug: string) => history[slug]?.percent ?? 0;
  const statusOf = (post: PostItem) => postStatus(history[post.slug]?.percent ?? null, isNewPost(post.date, now));

  return (
    <section id="latest" className="hm-latest k-sec">
      <div className="k-sech">
        <span className="t">Latest</span>
        <span className="rule" />
        <Link className="c" href="/writing">
          all {posts.length} posts · archive by year →
        </Link>
      </div>
      <div className="k-kbar">
        <label className="k-srch">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
            <circle cx="7" cy="7" r="4.5" />
            <path d="M10.5 10.5 14 14" />
          </svg>
          <Typeahead
            ref={filterRef}
            value={query}
            onChange={setQuery}
            items={suggestions}
            recentScope="latest"
            placeholder="Filter by title, tag or code…"
            aria-label="Filter posts"
          />
          <KeyHint>/</KeyHint>
        </label>
        <ScrollStrip label="Topic" selected={topic}>
          <TopicChip label="All" color="var(--fg)" count={posts.length} selected={topic === null} onClick={() => setTopic(null)} />
          {topics.map((t) => {
            const look = looks[t.key];
            return (
              <TopicChip
                key={t.key}
                label={look?.label ?? t.key}
                color={look?.color ?? "var(--fg)"}
                count={t.count}
                selected={topic === t.key}
                onClick={() => setTopic(t.key)}
              />
            );
          })}
        </ScrollStrip>
        <span className="k-vr" />
        <Select
          ariaLabel="Sort"
          value={sort}
          onChange={(next) => setSort(next as PostSort)}
          options={POST_SORTS.map((s) => ({ value: s, label: SORT_LABELS[s] }))}
        />
        <div className="k-vw" role="group" aria-label="View">
          <button className={view === "grid" ? "on" : ""} type="button" aria-label="Grid" aria-pressed={view === "grid"} onClick={() => changeView("grid")}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
              <rect x="2" y="2" width="5" height="5" rx="1" />
              <rect x="9" y="2" width="5" height="5" rx="1" />
              <rect x="2" y="9" width="5" height="5" rx="1" />
              <rect x="9" y="9" width="5" height="5" rx="1" />
            </svg>
          </button>
          <button className={view === "list" ? "on" : ""} type="button" aria-label="List" aria-pressed={view === "list"} onClick={() => changeView("list")}>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
              <path d="M2.5 4h11M2.5 8h11M2.5 12h11" />
            </svg>
          </button>
        </div>
      </div>
      <div className="k-cap hm-count">{countLine}</div>

      {view === "grid" ? (
        <div className="feat-grid hm-grid k-stag">
          {shown.map((post, i) => {
            const look = lookOf(post, looks);
            const percent = percentOf(post.slug);
            const isSaved = saved.has(post.slug);
            const status = statusOf(post);
            return (
              <div key={post.slug} className="k-cell" style={topicStyle(look.color, i)}>
                <article className="k-pc k-lift">
                  <Link className="cv" href={postPath(post.slug)} aria-hidden="true" tabIndex={-1}>
                    <span className="bdg k-tp">{look.label}</span>
                    <PostCover metadata={post.metadata} caption={glyphCaption(postGlyph(post.metadata))} />
                  </Link>
                  <div className="m">
                    <TopicPill label={look.label} color={look.color} />
                    <span>{post.reading_min} min</span>
                    <span className="dt">{shortDate(post.date)}</span>
                    {status && <StatusLabel {...status} />}
                  </div>
                  <h3>
                    <Link href={postPath(post.slug)} data-vt-series={post.series?.name}>{displayTitle(post.title)}</Link>
                  </h3>
                  <p>{post.summary}</p>
                  <div className="ft">
                    <span>
                      {shortDate(post.date)} · {post.reading_min} min
                      {post.series && (
                        <>
                          {" · "}
                          <span style={{ color: "var(--vio)" }}>{post.series.name}</span>
                        </>
                      )}
                    </span>
                    {status && <StatusLabel {...status} />}
                    <button
                      className={isSaved ? "save on" : "save"}
                      type="button"
                      aria-label={isSaved ? "Remove from saved" : "Save for later"}
                      aria-pressed={isSaved}
                      onClick={() => toggleSaved(post.slug)}
                    >
                      <SaveIcon />
                    </button>
                  </div>
                  <span className="prog" style={{ "--w": `${Math.min(100, percent)}%` } as CSSProperties} />
                </article>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="k-tbl k-stag">
          <div className="k-tr th hm-tr">
            <span />
            <span>Date</span>
            <span>Post</span>
            <span>Topic</span>
            <span style={{ textAlign: "right" }}>Read</span>
            <span />
          </div>
          {shown.map((post) => {
            const look = lookOf(post, looks);
            const percent = percentOf(post.slug);
            const state = percent >= READ_PERCENT ? "read" : percent > 0 ? "started" : "none";
            return (
              <Link key={post.slug} className="k-tr hm-tr" href={postPath(post.slug)} data-vt-series={post.series?.name}>
                <SeenGlyph state={state} />
                <span className="k-num">{shortDate(post.date)}</span>
                <span className="k-pt">
                  {displayTitle(post.title)}
                  <small>{post.summary}</small>
                </span>
                <TopicPill label={look.label} color={look.color} />
                <span className="k-best">{post.reading_min} min</span>
                <span className={saved.has(post.slug) ? "hm-save on" : "hm-save"} aria-label={saved.has(post.slug) ? "Saved" : undefined}>
                  <SaveIcon />
                </span>
              </Link>
            );
          })}
        </div>
      )}
      <div className="hm-more">
        <Link className="k-btn" href="/writing">
          Show all {posts.length} posts <span className="kb">→</span>
        </Link>
      </div>
    </section>
  );
}
