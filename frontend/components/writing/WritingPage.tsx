"use client";

import { KeyHint } from "../KeyHint";
import { postSuggestions } from "../../lib/search/suggestSources";
import { Typeahead } from "../ui/Typeahead";
import type { Suggestion } from "../../lib/search/suggest";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Fragment, useEffect, useMemo, useState, type CSSProperties } from "react";
import { API, type PostItem } from "../../lib/api";
import { useChangedSinceRead } from "../../lib/changesSeen";
import { postPath } from "../../lib/cmsPages";
import type { PopularPost } from "../../lib/popular";
import { READ_PERCENT, useReadHistory, type ReadHistory } from "../../lib/readHistory";
import { toggleSaved, useSavedPosts } from "../../lib/savedPosts";
import { seriesTopic, type SeriesRecord } from "../../lib/series";
import { isTyping } from "../../lib/shortcuts";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import {
  activityGrid,
  activityTotal,
  commonestTag,
  groupByMonth,
  groupByYear,
  monthCounts,
  paginate,
  parseWritingQuery,
  readPercent,
  selectPosts,
  splitPinned,
  recentlyRevised,
  writingHref,
  weekEnd,
  writingTiles,
  type Density,
  type HeatCell,
  type Kind,
  type Length,
  type ReadState,
  type ReaderState,
  type Sort,
  type View,
  type WritingQuery,
} from "../../lib/writing";
import { HeaderPlace } from "../header/HeaderPlace";
import { PostCover } from "../cover/PostCover";
import EmptyState from "../ui/EmptyState";
import StatusLabel from "../ui/StatusLabel";
import { ArticlesPhone, FilterSheet } from "./WritingPhone";
import { articleInsights, type ArticleInsight } from "../../lib/articleInsights";
import { AgentCaption, AgentInsightCards } from "./AgentInsights";
import { useAgentInsights } from "../../lib/admin/useAgentInsights";
import { isNewPost } from "../../lib/home";
import { postStatus } from "../../lib/statusLabel";
import { Select } from "@/components/ui/Select";
import { formatDay, formatMonth } from "../../lib/dates";

const STATE_LABELS: [ReadState, string][] = [
  ["all", "All"],
  ["unread", "Unread"],
  ["started", "Started"],
  ["read", "Read"],
  ["saved", "Saved"],
];
const LENGTH_LABELS: [Length, string][] = [
  ["short", "<8m"],
  ["any", "any"],
  ["long", "15m+"],
];
const KIND_LABELS: [Kind, string][] = [
  ["all", "All"],
  ["series", "Series"],
  ["standalone", "Standalone"],
];
const DENSITY_LABELS: [Density, string][] = [
  ["comfortable", "Roomy"],
  ["compact", "Compact"],
];
const SORT_LABELS: [Sort, string][] = [
  ["newest", "Newest"],
  ["oldest", "Oldest"],
  ["shortest", "Shortest"],
  ["longest", "Longest"],
];
const VIEW_LABELS: [View, string, string][] = [
  ["list", "List", "L"],
  ["grid", "Grid", "G"],
  ["time", "Timeline", "T"],
];

const shortDate = (iso: string) => formatDay(iso);
const monthYear = (iso: string) => formatMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), "short");
const monthLong = (iso: string) => formatMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), "long");
const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function day(iso: string | null, format = shortDate): string {
  return iso ? format(iso) : "";
}

/** A post's topic as the page shows it: the record's label and colour, else the key itself. */
type TopicLookup = (key: string) => { key: string; label: string; color: string; cover: Topic["cover"]; start_here: string[] };

function topicLookup(topics: Topic[]): TopicLookup {
  const byKey = new Map(topics.map((t) => [t.key, t]));
  return (key) => {
    const topic = byKey.get(key);
    return { key, label: topic?.label ?? key, color: topicColor(key), cover: topic?.cover ?? "sys", start_here: topic?.start_here ?? [] };
  };
}

/** Topics with posts, most first: the phone's chips and the rail's rows. */
function topicCounts(posts: PostItem[]): { key: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    const key = deriveTopic(post.metadata);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()].map(([key, count]) => ({ key, count })).sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

/**
 * The text in the page's find field. Typing filters the posts; the address follows once the reader pauses.
 * One state for the desktop rail's field and the phone's, so they never disagree.
 */
function useFilterText(query: WritingQuery): [string, (value: string) => void] {
  const router = useRouter();
  const [text, setText] = useState(query.q);
  useEffect(() => {
    if (text.trim() === query.q) return;
    const timer = setTimeout(() => router.replace(writingHref(query, { q: text.trim() }), { scroll: false }), 250);
    return () => clearTimeout(timer);
  }, [text, query, router]);
  useEffect(() => setText(query.q), [query.q]);
  return [text, setText];
}

function seriesLabel(post: PostItem): string {
  return post.series ? `${post.series.name} · ${post.series.part}` : "";
}

/** The Writing board: every post, filtered from the rail and the bar, as a list, grid or timeline. */
export default function WritingPage({
  posts,
  topics,
  series,
  popular,
  featured,
  tagNotes,
}: {
  posts: PostItem[];
  topics: Topic[];
  series: SeriesRecord[];
  popular: PopularPost[];
  /** Home's featured slugs, in order: the first few also lead this page. */
  featured: string[];
  /** The owner's description of each tag that has one, by tag. */
  tagNotes: Record<string, string>;
}) {
  const router = useRouter();
  const query = parseWritingQuery(new URLSearchParams(useSearchParams().toString()));
  const history = useReadHistory();
  const saved = useSavedPosts();
  const reader: ReaderState = { history, saved };
  const lookup = topicLookup(topics);

  const selected = selectPosts(posts, query, reader);
  // Pins lead the first page of the list and grid; the timeline stays strictly chronological.
  const { pinned, rest } = query.view === "time" ? { pinned: [], rest: selected } : splitPinned(selected, featured);
  const page = paginate(rest, query.page);
  const leading = query.page <= 1 ? pinned : [];
  const current = query.topic ? lookup(query.topic) : null;
  const go = (patch: Partial<WritingQuery>) => router.replace(writingHref(query, patch), { scroll: false });
  const [sheet, setSheet] = useState(false);
  // "New" and the reading weeks are the visitor's clock, so they wait for the page to mount.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const [text, setText] = useFilterText(query);
  const suggestions = useMemo(() => postSuggestions(posts), [posts]);
  const topicChips = topicCounts(posts);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const view = VIEW_LABELS.find(([, , key]) => key.toLowerCase() === e.key.toLowerCase())?.[0];
      if (view) router.replace(writingHref(query, { view }), { scroll: false });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, query]);

  return (
    <div className="ly-page wri-page">
      <HeaderPlace tab="All articles" />
      <ArticlesPhone
        posts={posts}
        selected={selected}
        leading={leading}
        page={page}
        query={query}
        reader={reader}
        look={lookup}
        topicChips={topicChips}
        text={text}
        onText={setText}
        suggestions={suggestions}
        now={now}
        sheetOpen={sheet}
        onSheet={setSheet}
        onFilter={go}
      />
      <WritingHead posts={posts} reader={reader} />
      <InsightsPanel posts={posts} series={series} history={history} lookup={lookup} />

      <div className="ly-lay">
        <WritingRail
          posts={posts}
          shown={selected.length}
          topics={topics}
          series={series}
          query={query}
          history={history}
          lookup={lookup}
          text={text}
          onText={setText}
          suggestions={suggestions}
        />

        <div className="ly-cp">
          <FilterBar query={query} lookup={lookup} go={go} />
          {query.tag && tagNotes[query.tag] && <p className="k-lede wri-tagnote">{tagNotes[query.tag]}</p>}

          {selected.length === 0 ? (
            <EmptyState
              title={posts.length === 0 ? "Nothing published yet" : "No posts match these filters"}
              text={posts.length === 0 ? "Posts show up here as soon as the first one is published." : "Try a different topic or clear the filters."}
              action={
                posts.length > 0 ? (
                  <Link className="k-btn xs" href="/writing">
                    Clear all
                  </Link>
                ) : undefined
              }
            />
          ) : query.view === "list" ? (
            <PostTable posts={page.items} pinned={leading} lookup={lookup} reader={reader} current={current} dense={query.density === "compact"} />
          ) : query.view === "grid" ? (
            <PostGrid posts={[...leading, ...page.items]} pinned={leading} lookup={lookup} history={history} now={now} />
          ) : (
            <Timeline posts={selected} lookup={lookup} />
          )}

          {selected.length > 0 && query.view !== "time" && (
            <div className="wri-foot">
              <span className="cap">
                Showing {page.from}–{page.to} of {page.total}
                {current ? ` in ${current.label}` : ""}
              </span>
              <Pagination query={query} page={page.page} pages={page.pages} />
            </div>
          )}
        </div>

        <aside className="ly-rp">
          <RecentlyRevised posts={posts} />
          {popular.length > 0 && <MostRead popular={popular} />}
          <Follow current={current} />
        </aside>
      </div>

      <ActivityHeatmap posts={posts} query={query} lookup={lookup} shown={selected.length} go={go} />
      {sheet && <FilterSheet query={query} shown={selected.length} onFilter={go} onClose={() => setSheet(false)} />}
    </div>
  );
}

function WritingHead({ posts, reader }: { posts: PostItem[]; reader: ReaderState }) {
  // Counted after mount: "this year" and the reader's history are the visitor's, not the server's.
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);
  const tiles = writingTiles(posts, reader, today ?? new Date(0));
  const readPercentShown = Math.round(tiles.readShare * 100);
  return (
    <div className="ly-head">
      <div className="ly-ttl">
        <div className="ly-crumb" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <span>Articles</span>
          <i>/</i>
          <span>All articles</span>
        </div>
        <h1 className="ly-h1">
          All <em className="rgb">articles.</em>
        </h1>
      </div>
      <div className="ly-tiles">
        <div className="ly-tl">
          <em>Posts</em>
          <strong>{tiles.posts}</strong>
          {tiles.since && <small>since {day(tiles.since, monthYear)}</small>}
        </div>
        <div className="ly-tl ring">
          <span className="ly-bigring" style={{ "--p": readPercentShown, "--c": "var(--grn)" } as CSSProperties}>
            <b>{tiles.read}</b>
          </span>
          <span>
            <em>Read</em>
            <strong>{readPercentShown}%</strong>
            <small>{tiles.started} in progress</small>
          </span>
        </div>
        <div className="ly-tl hot" style={{ "--c": "var(--acc)" } as CSSProperties}>
          <em>Saved</em>
          <strong>{tiles.saved}</strong>
          <small>
            <span className="ly-dotp" style={{ "--c": "var(--acc)" } as CSSProperties} />
            for later
          </small>
        </div>
        <div className="ly-tl">
          <em>This year</em>
          <strong>{today ? tiles.thisYear : "–"}</strong>
          <small>{today ? `about ${Math.round(tiles.perMonth)} a month` : "\u00a0"}</small>
        </div>
      </div>
    </div>
  );
}

function readCount(slugs: string[], history: ReadHistory): number {
  return slugs.filter((slug) => readPercent(history, slug) >= READ_PERCENT).length;
}

function share(done: number, total: number): string {
  return `${total ? Math.round((done / total) * 100) : 0}%`;
}

function WritingRail({
  posts,
  shown,
  topics,
  series,
  query,
  history,
  lookup,
  text,
  onText,
  suggestions,
}: {
  posts: PostItem[];
  /** How many posts the filters leave, so typing in the field answers beside it. */
  shown: number;
  topics: Topic[];
  series: SeriesRecord[];
  query: WritingQuery;
  history: ReadHistory;
  lookup: TopicLookup;
  text: string;
  onText: (value: string) => void;
  suggestions: Suggestion[];
}) {
  const postsByTopic = new Map<string, PostItem[]>();
  for (const post of posts) {
    const key = deriveTopic(post.metadata);
    if (key) postsByTopic.set(key, [...(postsByTopic.get(key) ?? []), post]);
  }
  const description = new Map(topics.map((t) => [t.key, t.description]));
  const topicRows = [...postsByTopic.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const allRead = readCount(posts.map((p) => p.slug), history);
  const shownSeries = series.filter((s) => s.parts.length > 0);

  return (
    <aside className="ly-lp rail" aria-label="Topics and series">
      <div className="rail-head">
        <div className="rail-h">Browse by</div>
        <Typeahead
          className="rail-in"
          value={text}
          onChange={onText}
          items={suggestions}
          recentScope="writing"
          placeholder="Filter posts…"
          aria-label="Filter posts"
          data-page-filter
        />
        <div className="cap" role="status">
          {shown} {shown === 1 ? "post" : "posts"}
        </div>
      </div>
      {/* At tablet width the rail's cards are too tall to put before the list: the topics become one row of chips (board 4, M40). */}
      <div className="wri-topic-row" role="group" aria-label="Topic">
        <Link className={`wri-chip${query.topic ? "" : " on"}`} href={writingHref(query, { topic: null })} aria-current={query.topic ? undefined : "true"}>
          All {posts.length}
        </Link>
        {topicRows.map(([key, topicPosts]) => (
          <Link
            key={key}
            className={`wri-chip${query.topic === key ? " on" : ""}`}
            href={writingHref(query, { topic: key })}
            aria-current={query.topic === key ? "true" : undefined}
            style={{ "--c": lookup(key).color } as CSSProperties}
          >
            <i />
            {lookup(key).label} {topicPosts.length}
          </Link>
        ))}
      </div>
      <div className="rail-list">
        <div className="rail-g">
          <div className="rail-gh">
            <span>Topics</span>
            <span>{topicRows.length}</span>
          </div>
          <Link
            className={`rail-row${query.topic ? "" : " on"}`}
            href={writingHref(query, { topic: null })}
            style={{ "--c": "var(--fg)", "--w": share(allRead, posts.length), "--i": 0 } as CSSProperties}
          >
            <span className="rail-top">
              <span className="rail-t">All articles</span>
              <span className="rail-m">{posts.length}</span>
            </span>
            <span className="rail-bar">
              <u />
            </span>
            <span className="rail-why">Every post and series part, newest first.</span>
            <span className="rail-tags">
              <span className="rail-tp">{allRead} read</span>
              <span className="rail-k">all</span>
            </span>
          </Link>
          {topicRows.map(([key, topicPosts], i) => {
            const topic = lookup(key);
            const done = readCount(topicPosts.map((p) => p.slug), history);
            const tag = commonestTag(topicPosts);
            return (
              <Link
                key={key}
                className={`rail-row${query.topic === key ? " on" : ""}`}
                href={writingHref(query, { topic: key })}
                style={{ "--c": topic.color, "--w": share(done, topicPosts.length), "--i": i + 1 } as CSSProperties}
              >
                <span className="rail-top">
                  <span className="rail-t">{topic.label}</span>
                  <span className="rail-m">{topicPosts.length}</span>
                </span>
                <span className="rail-bar">
                  <u />
                </span>
                {description.get(key) && <span className="rail-why">{description.get(key)}</span>}
                <span className="rail-tags">
                  {tag && <span className="rail-tp">#{tag}</span>}
                  <span className="rail-k">topic · {done} read</span>
                </span>
              </Link>
            );
          })}
        </div>
        {shownSeries.length > 0 && (
          <div className="rail-g">
            <div className="rail-gh">
              <span>Series</span>
              <span>{shownSeries.length}</span>
            </div>
            {shownSeries.map((s) => {
              const done = readCount(s.parts.map((p) => p.slug), history);
              const topicKey = seriesTopic(s);
              const status = done === s.parts.length ? "read" : s.status === "complete" ? "complete" : "in progress";
              return (
                <Link
                  key={s.slug}
                  className="rail-row"
                  href={`/series/${s.slug}`}
                  style={{ "--c": "var(--vio)", "--w": share(done, s.parts.length) } as CSSProperties}
                >
                  <span className="rail-top">
                    <span className="rail-t">{s.name}</span>
                    <span className="rail-m">
                      {done}/{s.parts.length}
                    </span>
                  </span>
                  <span className="rail-bar">
                    <u />
                  </span>
                  {s.description && <span className="rail-why">{s.description}</span>}
                  <span className="rail-tags">
                    {topicKey && <span className="rail-tp">{lookup(topicKey).label}</span>}
                    <span className="rail-k">series · {status}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
}

function FilterBar({
  query,
  lookup,
  go,
}: {
  query: WritingQuery;
  lookup: TopicLookup;
  go: (patch: Partial<WritingQuery>) => void;
}) {
  const chips: { label: string; color: string; clear: Partial<WritingQuery> }[] = [
    ...(query.topic ? [{ label: lookup(query.topic).label, color: lookup(query.topic).color, clear: { topic: null } }] : []),
    ...(query.tag ? [{ label: `#${query.tag}`, color: "var(--acc)", clear: { tag: null } }] : []),
    ...(query.q ? [{ label: `“${query.q}”`, color: "var(--fg)", clear: { q: "" } }] : []),
    ...(query.week ? [{ label: `Week of ${day(query.week)}`, color: "var(--acc)", clear: { week: null } }] : []),
  ];
  return (
    <>
    <div className="k-kbar wri-kbar">
      <span className="wri-lab">Filters</span>
      {chips.map((chip) => (
        <button
          key={chip.label}
          type="button"
          className="k-chip sm on"
          style={{ "--c": chip.color } as CSSProperties}
          onClick={() => go(chip.clear)}
          aria-label={`Remove filter ${chip.label}`}
        >
          {chip.label}
          <span className="x" aria-hidden="true">
            ×
          </span>
        </button>
      ))}
      {chips.length > 0 && (
        <button className="k-btn ghost xs" type="button" onClick={() => go({ topic: null, tag: null, q: "", week: null })}>
          Clear all
        </button>
      )}
      <span className="wri-gap" />
      <div className="k-seg" role="group" aria-label="Read state">
        {STATE_LABELS.map(([state, label]) => (
          <button key={state} type="button" className={query.state === state ? "on" : ""} aria-pressed={query.state === state} onClick={() => go({ state })}>
            {label}
          </button>
        ))}
      </div>
      <div className="k-seg mono" role="group" aria-label="Length">
        {LENGTH_LABELS.map(([length, label]) => (
          <button key={length} type="button" className={query.length === length ? "on" : ""} aria-pressed={query.length === length} onClick={() => go({ length })}>
            {label}
          </button>
        ))}
      </div>
      <Select
        className="wri-sort"
        ariaLabel="Sort"
        value={query.sort}
        onChange={(sort) => go({ sort: sort as Sort })}
        options={SORT_LABELS.map(([sort, label]) => ({ value: sort, label }))}
      />
      <div className="k-seg" role="group" aria-label="View">
        {VIEW_LABELS.map(([view, label, key]) => (
          <button key={view} type="button" className={query.view === view ? "on" : ""} aria-pressed={query.view === view} onClick={() => go({ view })}>
            {label}
            <KeyHint>{key}</KeyHint>
          </button>
        ))}
      </div>
    </div>
    <div className="k-kbar wri-kbar wri-kbar-sub">
      <span className="wri-lab">Show</span>
      <div className="k-seg" role="group" aria-label="Kind">
        {KIND_LABELS.map(([kind, label]) => (
          <button key={kind} type="button" className={query.kind === kind ? "on" : ""} aria-pressed={query.kind === kind} onClick={() => go({ kind })}>
            {label}
          </button>
        ))}
      </div>
      <span className="wri-gap" />
      {query.view === "list" && (
        <div className="k-seg" role="group" aria-label="Density">
          {DENSITY_LABELS.map(([density, label]) => (
            <button key={density} type="button" className={query.density === density ? "on" : ""} aria-pressed={query.density === density} onClick={() => go({ density })}>
              {label}
            </button>
          ))}
        </div>
      )}
    </div>
    </>
  );
}

function SaveToggle({ slug, saved }: { slug: string; saved: boolean }) {
  return (
    <button
      type="button"
      className={`wri-save${saved ? " on" : ""}`}
      aria-pressed={saved}
      aria-label={saved ? "Saved — remove from saved" : "Save for later"}
      onClick={() => toggleSaved(slug)}
    >
      <svg viewBox="0 0 16 16" width="15" height="15" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" aria-hidden="true">
        <path d="M4 2.5h8v11l-4-3-4 3z" />
      </svg>
    </button>
  );
}

function PostTable({
  posts,
  pinned,
  lookup,
  reader,
  current,
  dense,
}: {
  posts: PostItem[];
  /** Posts that lead the first page under their own "Pinned" heading. */
  pinned: PostItem[];
  lookup: TopicLookup;
  reader: ReaderState;
  current: ReturnType<TopicLookup> | null;
  dense: boolean;
}) {
  const changedSinceRead = useChangedSinceRead();
  const renderRow = (post: PostItem, i: number, pin: boolean) => {
    const percent = readPercent(reader.history, post.slug);
    const topicKey = deriveTopic(post.metadata);
    const topic = topicKey ? lookup(topicKey) : null;
    return (
      <div key={post.slug} className="k-tr wri-row" style={{ "--i": Math.min(i, 12) } as CSSProperties}>
        <span
          className={percent >= READ_PERCENT ? "st y" : percent > 0 ? "st h" : "st"}
          role="img"
          aria-label={percent >= READ_PERCENT ? "Read" : percent > 0 ? "Started" : "Not read"}
        />
        <span className="num">{day(post.date)}</span>
        <Link className="pt" href={postPath(post.slug)}>
          {post.title}
          {changedSinceRead(post.slug, post.changed) && <span className="badge-upd">● updated</span>}
          {post.summary && <small>{post.summary}</small>}
        </Link>
        <span className="k-tp" style={topic ? ({ "--c": topic.color } as CSSProperties) : undefined}>
          {topic?.label ?? ""}
        </span>
        <span className="tags wri-series">{seriesLabel(post)}</span>
        <span className="best">{post.reading_min} min</span>
        <SaveToggle slug={post.slug} saved={reader.saved.has(post.slug)} />
      </div>
    );
  };
  return (
    <div className={`k-tbl k-stag wri-table${dense ? " dense" : ""}`}>
      <div className="k-tr th">
        <span />
        <span>Date</span>
        <span>Post</span>
        <span>Topic</span>
        <span>Series</span>
        <span style={{ textAlign: "right" }}>Read</span>
        <span />
      </div>
      {pinned.length > 0 && (
        <Fragment>
          <div className="k-tr yr wri-mo">
            <span>Pinned</span>
            <span>{pinned.length}</span>
          </div>
          {pinned.map((post, i) => renderRow(post, i, true))}
        </Fragment>
      )}
      {groupByMonth(posts).map(({ month, posts: monthPosts }) => (
        <Fragment key={month}>
          <div className="k-tr yr wri-mo">
            <span>{month === "undated" ? "Undated" : day(`${month}-01`, monthLong)}</span>
            <span>
              {monthPosts.length} {current ? `in ${current.label}` : monthPosts.length === 1 ? "post" : "posts"}
            </span>
          </div>
          {monthPosts.map((post, i) => renderRow(post, i, false))}
        </Fragment>
      ))}
    </div>
  );
}

function PostGrid({ posts, pinned, lookup, history, now }: { posts: PostItem[]; pinned: PostItem[]; lookup: TopicLookup; history: ReadHistory; now: Date | null }) {
  const pinnedSlugs = new Set(pinned.map((post) => post.slug));
  const changedSinceRead = useChangedSinceRead();
  return (
    <div className="k-g3 k-stag">
      {posts.map((post, i) => {
        const topicKey = deriveTopic(post.metadata);
        const topic = lookup(topicKey);
        const glyph = typeof post.metadata?.glyph === "string" ? post.metadata.glyph : "";
        const status = postStatus(history[post.slug] ? readPercent(history, post.slug) : null, now !== null && isNewPost(post.date, now));
        return (
          <article key={post.slug} className="k-pc k-lift" style={{ "--c": topic.color, "--i": i } as CSSProperties}>
            <Link className="cv" href={postPath(post.slug)} aria-label={post.title}>
              {topicKey && (
                <span className="bdg tp" style={{ "--c": topic.color } as CSSProperties}>
                  {topic.label}
                </span>
              )}
              <PostCover metadata={post.metadata} topicCover={topic.cover} caption={glyph} />
            </Link>
            <h3>
              {pinnedSlugs.has(post.slug) && <span className="wri-pin">◆ Pinned</span>}
              <Link href={postPath(post.slug)}>{post.title}</Link>
            </h3>
            {post.summary && <p>{post.summary}</p>}
            <div className="ft">
              <span>
                {day(post.date)} · {post.reading_min} min
              </span>
              {changedSinceRead(post.slug, post.changed) && <span className="badge-upd">● updated</span>}
              <span className="wri-series">{seriesLabel(post)}</span>
              {status && <StatusLabel kind={status.kind} percent={status.percent} />}
            </div>
            <span className="prog" style={{ "--w": `${readPercent(history, post.slug)}%` } as CSSProperties} />
          </article>
        );
      })}
    </div>
  );
}

function Timeline({ posts, lookup }: { posts: PostItem[]; lookup: TopicLookup }) {
  const byNewest = [...posts].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  return (
    <div className="wri-tl k-stag">
      {groupByYear(byNewest).map(({ year, posts: yearPosts }) => (
        <section key={year} className="ly-pn wri-tl-year">
          <div className="wri-tl-h">
            <b>{year}</b>
            <span className="cap">
              {yearPosts.length} {yearPosts.length === 1 ? "post" : "posts"}
            </span>
          </div>
          <div className="wri-months">
            {monthCounts(yearPosts).map((count, month) => (
              <div key={month}>
                <i style={{ "--n": Math.min(count * 22, 90) } as CSSProperties} data-tip={`${count} in ${MONTH_LETTERS[month]}`} />
                <span className="cap">{MONTH_LETTERS[month]}</span>
              </div>
            ))}
          </div>
          <div className="wri-tl-items">
            {yearPosts.map((post) => (
              <Link key={post.slug} href={postPath(post.slug)} className="k-frow">
                <span>
                  <span className="num">{day(post.date)}</span>
                  <i className="dot" style={{ "--c": lookup(deriveTopic(post.metadata)).color } as CSSProperties} />
                  <span className="wri-tl-t">{post.title}</span>
                </span>
                <span>{post.reading_min} min</span>
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function Pagination({ query, page, pages }: { query: WritingQuery; page: number; pages: number }) {
  if (pages <= 1) return null;
  return (
    <nav className="k-pg" aria-label="Pages">
      {page > 1 ? <Link href={writingHref(query, { page: page - 1 })} aria-label="Previous page">←</Link> : <span className="dis">←</span>}
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <Link key={n} className={n === page ? "on" : undefined} href={writingHref(query, { page: n })} aria-current={n === page ? "page" : undefined}>
          {n}
        </Link>
      ))}
      {page < pages ? <Link href={writingHref(query, { page: page + 1 })} aria-label="Next page">→</Link> : <span className="dis">→</span>}
    </nav>
  );
}

function RecentlyRevised({ posts }: { posts: PostItem[] }) {
  const revised = recentlyRevised(posts);
  if (revised.length === 0) return null;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Recently revised</span>
      </h5>
      <div className="wri-revised">
        {revised.map((post) => (
          <Link key={post.slug} href={postPath(post.slug)} className="k-frow">
            <span>
              <span className="badge-upd">● updated</span>
              <span className="wri-tl-t">{post.title}</span>
            </span>
            <span>{post.reading_min} min</span>
          </Link>
        ))}
      </div>
    </section>
  );
}

/**
 * The slot the publishing heat map used to fill. The owner, signed in, sees the agent's insights about the site
 * (`components/writing/AgentInsights`, AGENT-PLAN §38); every other visitor sees insights from their own reading
 * history (`lib/articleInsights`), worked out in the browser after mount. Until either is known the panel holds its
 * height with a line of the same size.
 */
function InsightsPanel({ posts, series, history, lookup }: { posts: PostItem[]; series: SeriesRecord[]; history: ReadHistory; lookup: TopicLookup }) {
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const agent = useAgentInsights("articles");
  const insights: ArticleInsight[] = ready && agent.state.mode === "reader" ? articleInsights(posts, series, history, (key) => lookup(key).label) : [];
  return (
    <section className="ly-pn wri-ins" aria-label="Insights">
      <h5 className="ly-pnh">
        <span>Insights</span>
        {agent.state.mode === "agent" ? (
          <AgentCaption fetchedAt={agent.state.fetchedAt} busy={agent.state.busy} onRefresh={() => agent.reload(true)} />
        ) : (
          <span className="wri-cap">From your reading, on this device</span>
        )}
      </h5>
      {agent.state.mode === "agent" ? (
        <AgentInsightCards data={agent.state.data} pending={agent.pending} onAct={(insight) => void agent.answer(insight, "acted")} onDefer={agent.defer} onUndo={agent.undo} />
      ) : insights.length === 0 ? (
        <p className="wri-ins-none">{ready && agent.state.mode === "reader" ? "Nothing to point out yet. Read a few posts and this fills in." : "\u00a0"}</p>
      ) : (
        <div className="wri-ins-grid">
          {insights.map((insight) => (
            <Link key={insight.key} className="wri-ins-card k-lift" href={insight.action.href} style={{ "--c": insight.topic ? topicColor(insight.topic) : "var(--acc)" } as CSSProperties}>
              <span className="kind">
                <i aria-hidden="true" />
                {INSIGHT_KINDS[insight.kind]}
              </span>
              <b>{insight.headline}</b>
              <span className="why">{insight.evidence}</span>
              <span className="go">{insight.action.label} →</span>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}

const INSIGHT_KINDS: Record<ArticleInsight["kind"], string> = {
  resume: "Unfinished",
  series: "Series",
  fresh: "New",
  topic: "Topic",
  short: "A quick one",
  start: "Where to start",
};

/** A year of publishing at a glance: one cell per day, shaded by how many posts went out. */
function ActivityHeatmap({
  posts,
  query,
  lookup,
  shown,
  go,
}: {
  posts: PostItem[];
  query: WritingQuery;
  lookup: TopicLookup;
  /** How many posts the filters leave, so the caption can say what picking a week did. */
  shown: number;
  go: (patch: Partial<WritingQuery>) => void;
}) {
  // Filled in after mount: the grid ends on the visitor's today, which the server can't know. Until then an
  // empty grid of the same shape holds the space, so the page below does not jump when the real one arrives.
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);
  const grid = activityGrid(posts, today ?? new Date(0));
  const total = activityTotal(grid);
  const monthStarts = grid.map((week, i) => (i === 0 || week[0].date.slice(5, 7) !== grid[i - 1][0].date.slice(5, 7) ? week[0].date : ""));
  const weekRange = (start: string) => `${day(start)} – ${day(weekEnd(start))}`;

  // The list sits above the heatmap, so a picked week shows its result by bringing the list into view.
  function pickWeek(start: string) {
    const clearing = query.week === start;
    go({ week: clearing ? null : start });
    if (clearing) return;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document.querySelector(".wri-page .ly-cp")?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
  }

  return (
    <section className="ly-pn wri-heat" aria-label="Publishing activity">
      <h5 className="ly-pnh">
        <span>Publishing activity</span>
        <span className="wri-cap">
          {query.week ? (
            <>
              {weekRange(query.week)} · showing {shown} of {posts.length} ·{" "}
              <button type="button" className="wri-heat-clear" onClick={() => go({ week: null })}>
                clear
              </button>
            </>
          ) : today ? (
            `${total} ${total === 1 ? "post" : "posts"} in the last year · pick a week to filter`
          ) : (
            "\u00a0"
          )}
        </span>
      </h5>
      <div className="wri-heat-grid">
        {grid.map((week) => {
          const start = week[0].date;
          const count = week.reduce((sum, cell) => sum + cell.count, 0);
          return (
            <button
              key={start}
              type="button"
              className={`wri-heat-wk${query.week === start ? " on" : ""}`}
              disabled={count === 0}
              aria-pressed={query.week === start}
              aria-label={`${weekRange(start)}: ${count} ${count === 1 ? "post" : "posts"}`}
              onClick={() => pickWeek(start)}
            >
              {week.map((cell: HeatCell) => (
                <i
                  key={cell.date}
                  style={{ "--n": Math.min(cell.count * 45, 90), "--c": cell.topic ? lookup(cell.topic).color : "var(--acc)" } as CSSProperties}
                  data-tip={`${cell.count} on ${day(cell.date)}`}
                />
              ))}
            </button>
          );
        })}
      </div>
      <div className="wri-heat-months">
        {monthStarts.map((date, i) => (
          <span key={i}>{date ? MONTH_LETTERS[Number(date.slice(5, 7)) - 1] : ""}</span>
        ))}
      </div>
    </section>
  );
}

function MostRead({ popular }: { popular: PopularPost[] }) {
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Most read this month</span>
      </h5>
      <div className="ly-cards">
        {popular.map((item) => (
          <Link
            key={item.slug}
            className="ly-it"
            href={item.href}
            style={{ "--c": topicColor(item.topic ?? undefined), "--w": `${Math.round(item.share * 100)}%` } as CSSProperties}
          >
            <div className="ly-itt">
              <h5>{item.title}</h5>
              <span>#{item.rank}</span>
            </div>
            <span className="ly-itb" />
          </Link>
        ))}
      </div>
    </section>
  );
}

function Follow({ current }: { current: ReturnType<TopicLookup> | null }) {
  const feed = current ? `${API}/topics/${encodeURIComponent(current.key)}.xml` : `${API}/feed.xml`;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Follow {current?.label ?? "the writing"}</span>
      </h5>
      <div className="wri-follow">
        <Link className="k-btn go xs" href="/#subscribe">
          Subscribe
        </Link>
        <a className="k-btn xs" href={feed}>
          {current ? `${current.key}.xml` : "feed.xml"}
        </a>
      </div>
    </section>
  );
}
