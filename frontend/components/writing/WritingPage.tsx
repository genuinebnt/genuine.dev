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
import { isTyping } from "../../lib/shortcuts";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import {
  DEFAULT_QUERY,
  activityGrid,
  activityTotal,
  commonestTag,
  groupByMonth,
  groupByYear,
  monthCounts,
  paginate,
  parseWritingQuery,
  readPercent,
  readingStats,
  selectPosts,
  splitPinned,
  recentlyRevised,
  writingHref,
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
import { activeFilterCount } from "./filters";
import { isNewPost } from "../../lib/home";
import { postStatus } from "../../lib/statusLabel";
import { Select } from "@/components/ui/Select";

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

const shortDate = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const monthYear = new Intl.DateTimeFormat("en-US", { month: "short", year: "numeric", timeZone: "UTC" });
const monthLong = new Intl.DateTimeFormat("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function day(iso: string | null, format = shortDate): string {
  return iso ? format.format(new Date(`${iso}T00:00:00Z`)) : "";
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
  popular,
  featured,
}: {
  posts: PostItem[];
  topics: Topic[];
  popular: PopularPost[];
  /** Home's featured slugs, in order: the first few also lead this page. */
  featured: string[];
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
      <WritingTitle posts={posts} reader={reader} query={query} />

      <div className="wri-lay">
        <TopicsPane posts={posts} query={query} history={history} lookup={lookup} text={text} onText={setText} suggestions={suggestions} />

        <div className="wri-main">
          <FilterRow query={query} posts={posts} topicChips={topicChips} lookup={lookup} go={go} onSheet={setSheet} />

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
            <PostCards posts={[...leading, ...page.items]} pinned={leading} lookup={lookup} history={history} now={now} />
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
      </div>

      <ActivityHeatmap posts={posts} />
      <aside className="wri-more">
        <RecentlyRevised posts={posts} />
        {popular.length > 0 && <MostRead popular={popular} />}
        <Follow current={current} />
      </aside>
      {sheet && <FilterSheet query={query} shown={selected.length} onFilter={go} onClose={() => setSheet(false)} />}
    </div>
  );
}

const SORT_WORDS: Record<Sort, string> = { newest: "newest first", oldest: "oldest first", shortest: "shortest first", longest: "longest first" };

/** The page's name with the counts under it (board 4): "26 posts · 9 read · newest first". */
function WritingTitle({ posts, reader, query }: { posts: PostItem[]; reader: ReaderState; query: WritingQuery }) {
  const { read } = readingStats(posts, reader.history);
  return (
    <div className="wri-dh">
      <h1>
        All <em>articles.</em>
      </h1>
      <span className="cap">
        {posts.length} {posts.length === 1 ? "post" : "posts"} · {read} read · {SORT_WORDS[query.sort]}
      </span>
    </div>
  );
}

function readCount(slugs: string[], history: ReadHistory): number {
  return slugs.filter((slug) => readPercent(history, slug) >= READ_PERCENT).length;
}

function share(done: number, total: number): string {
  return `${total ? Math.round((done / total) * 100) : 0}%`;
}

/** The left pane (board 4): the find field, then every topic with how much of it this reader has read. */
function TopicsPane({
  posts,
  query,
  history,
  lookup,
  text,
  onText,
  suggestions,
}: {
  posts: PostItem[];
  query: WritingQuery;
  history: ReadHistory;
  lookup: TopicLookup;
  text: string;
  onText: (value: string) => void;
  suggestions: Suggestion[];
}) {
  const rows = [
    { key: null, label: "All articles", color: "var(--fg)", slugs: posts.map((p) => p.slug) },
    ...topicCounts(posts).map(({ key }) => ({
      key,
      label: lookup(key).label,
      color: lookup(key).color,
      slugs: posts.filter((p) => deriveTopic(p.metadata) === key).map((p) => p.slug),
    })),
  ];
  return (
    <aside className="wri-pane" aria-label="Topics">
      <Typeahead
        className="rail-in wri-fd"
        value={text}
        onChange={onText}
        items={suggestions}
        recentScope="writing"
        placeholder="Filter posts…"
        aria-label="Filter posts"
        data-page-filter
      />
      <b className="lab">Topics</b>
      {rows.map(({ key, label, color, slugs }) => {
        const done = readCount(slugs, history);
        const on = (query.topic ?? null) === key;
        return (
          <Link
            key={key ?? "all"}
            className={`wri-mini${on ? " on" : ""}`}
            href={writingHref(query, { topic: key })}
            aria-current={on ? "true" : undefined}
            style={{ "--c": color, "--r": done, "--u": slugs.length - done } as CSSProperties}
          >
            <b>{label}</b>
            <span>
              {done} / {slugs.length}
            </span>
            <u className="segs">
              <i />
              <i />
            </u>
          </Link>
        );
      })}
    </aside>
  );
}

/** Topic chips, an "Unread only" toggle, the Filters sheet, the sort and the view, on one row (board 4). */
function FilterRow({
  query,
  posts,
  topicChips,
  lookup,
  go,
  onSheet,
}: {
  query: WritingQuery;
  posts: PostItem[];
  topicChips: { key: string; count: number }[];
  lookup: TopicLookup;
  go: (patch: Partial<WritingQuery>) => void;
  onSheet: (open: boolean) => void;
}) {
  const extra = activeFilterCount({ ...query, sort: DEFAULT_QUERY.sort, state: query.state === "unread" ? "all" : query.state });
  const chips: { label: string; color: string; clear: Partial<WritingQuery> }[] = [
    ...(query.tag ? [{ label: `#${query.tag}`, color: "var(--acc)", clear: { tag: null } }] : []),
    ...(query.q ? [{ label: `“${query.q}”`, color: "var(--fg)", clear: { q: "" } }] : []),
  ];
  return (
    <div className="wri-fr">
      <div className="wri-chips" role="group" aria-label="Topic">
        <Link className={`wri-chip${query.topic ? "" : " on"}`} href={writingHref(query, { topic: null })} aria-current={query.topic ? undefined : "true"}>
          All {posts.length}
        </Link>
        {topicChips.map(({ key, count }) => (
          <Link
            key={key}
            className={`wri-chip${query.topic === key ? " on" : ""}`}
            href={writingHref(query, { topic: key })}
            aria-current={query.topic === key ? "true" : undefined}
            style={{ "--c": lookup(key).color } as CSSProperties}
          >
            <i />
            {lookup(key).label} {count}
          </Link>
        ))}
        <button
          type="button"
          className={`wri-chip${query.state === "unread" ? " on" : ""}`}
          aria-pressed={query.state === "unread"}
          onClick={() => go({ state: query.state === "unread" ? "all" : "unread" })}
        >
          Unread only
        </button>
        {chips.map((chip) => (
          <button key={chip.label} type="button" className="wri-chip on" style={{ "--c": chip.color } as CSSProperties} aria-label={`Remove filter ${chip.label}`} onClick={() => go(chip.clear)}>
            {chip.label}
            <span aria-hidden="true">×</span>
          </button>
        ))}
      </div>
      <button className="wri-fbtn" type="button" aria-label={extra > 0 ? `Filters, ${extra} on` : "Filters"} aria-haspopup="dialog" onClick={() => onSheet(true)}>
        <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true">
          <path d="M2 4.5h12M4.5 8h7M7 11.5h2" />
        </svg>
        {extra > 0 && <u aria-hidden="true" />}
      </button>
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

/** The posts as board 4's cards: meta line, title, two lines of summary, a 64px cover and one progress bar. */
function PostCards({ posts, pinned, lookup, history, now }: { posts: PostItem[]; pinned: PostItem[]; lookup: TopicLookup; history: ReadHistory; now: Date | null }) {
  const pinnedSlugs = new Set(pinned.map((post) => post.slug));
  const changedSinceRead = useChangedSinceRead();
  return (
    <div className="feat-grid wri-cards k-stag">
      {posts.map((post, i) => {
        const topicKey = deriveTopic(post.metadata);
        const topic = lookup(topicKey);
        const percent = history[post.slug] ? readPercent(history, post.slug) : null;
        const status = postStatus(percent, now !== null && isNewPost(post.date, now));
        return (
          <div key={post.slug} className="k-cell" style={{ "--c": topic.color, "--i": Math.min(i, 12) } as CSSProperties}>
            <article className="wri-card">
              <div className="m">
                {topicKey && (
                  <span className="k-tp" style={{ "--c": topic.color } as CSSProperties}>
                    {topic.label}
                  </span>
                )}
                <span>{post.reading_min} min</span>
                <span>{day(post.date)}</span>
                {status && (
                  <span className="k">
                    <StatusLabel kind={status.kind} percent={status.percent} />
                  </span>
                )}
              </div>
              {seriesLabel(post) && <span className="sr wri-series">{seriesLabel(post)}</span>}
              <h3>
                {pinnedSlugs.has(post.slug) && <span className="wri-pin">◆ Pinned</span>}
                <Link href={postPath(post.slug)}>{post.title}</Link>
                {changedSinceRead(post.slug, post.changed) && <span className="badge-upd">● updated</span>}
              </h3>
              {post.summary && <p>{post.summary}</p>}
              <span className="tn" aria-hidden="true">
                <PostCover metadata={post.metadata} topicCover={topic.cover} />
              </span>
              <span className="bar" style={{ "--w": `${percent ?? 0}%` } as CSSProperties} />
            </article>
          </div>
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

/** A year of publishing at a glance: one cell per day, shaded by how many posts went out. */
function ActivityHeatmap({ posts }: { posts: PostItem[] }) {
  // Filled in after mount: the grid ends on the visitor's today, which the server can't know. Until then an
  // empty grid of the same shape holds the space, so the page below does not jump when the real one arrives.
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);
  const grid = activityGrid(posts, today ?? new Date(0));
  const total = activityTotal(grid);
  const monthStarts = grid.map((week, i) => (i === 0 || week[0].date.slice(5, 7) !== grid[i - 1][0].date.slice(5, 7) ? week[0].date : ""));
  return (
    <section className="ly-pn wri-heat" aria-label="Publishing activity">
      <h5 className="ly-pnh">
        <span>Publishing activity</span>
        <span className="wri-cap">
          {today ? `${total} ${total === 1 ? "post" : "posts"} in the last year` : "\u00a0"}
        </span>
      </h5>
      <div className="wri-heat-grid">
        {grid.map((week) => (
          <div key={week[0].date}>
            {week.map((cell: HeatCell) => (
              <i key={cell.date} style={{ "--n": Math.min(cell.count * 45, 90) } as CSSProperties} data-tip={`${cell.count} on ${day(cell.date)}`} />
            ))}
          </div>
        ))}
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
