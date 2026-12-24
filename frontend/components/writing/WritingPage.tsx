"use client";

import { FestivalLayer } from "../FestivalLayer";
import RollIn from "../ui/RollIn";
import Reflow from "../motion/Reflow";
import { KeyHint } from "../KeyHint";
import { displayTitle } from "../../lib/displayTitle";
import { postSuggestions } from "../../lib/search/suggestSources";
import { Typeahead } from "../ui/Typeahead";
import type { Suggestion } from "../../lib/search/suggest";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Fragment, useEffect, useMemo, useState, type ComponentProps, type CSSProperties } from "react";
import type { PostItem } from "../../lib/api";
import { BROWSER_API } from "../../lib/apiBase";
import { useChangedSinceRead } from "../../lib/changesSeen";
import { DENSITIES, writeComfortPrefs, type Density } from "../../lib/comfort";
import { useComfortPrefs } from "../../lib/useComfortPrefs";
import { postPath } from "../../lib/cmsPages";
import type { PopularPost } from "../../lib/popular";
import { READ_PERCENT, useReadHistory, type ReadHistory } from "../../lib/readHistory";
import { toggleSaved, useSavedPosts } from "../../lib/savedPosts";
import type { SeriesRecord } from "../../lib/series";
import { isTyping } from "../../lib/shortcuts";
import { deriveTopic, topicColor, type Topic } from "../../lib/topic";
import type { RankedTopic } from "../../lib/topicPage";
import {
  activityGrid,
  activityTotal,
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
  lastTwelveMonths,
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
import ReadPips from "../ui/ReadPips";
import Meter from "../ui/Meter";
import RankNumber from "../ui/RankNumber";
import SeenGlyph from "../ui/SeenGlyph";
import TileBars from "../ui/TileBars";
import TopicPill from "../ui/TopicPill";
import { pipState, type PipState } from "../../lib/readPips";
import StatusLabel from "../ui/StatusLabel";
import FillBar from "../ui/FillBar";
import { ArticlePages } from "./ArticlePages";
import { articleInsights, INSIGHT_KINDS, type ArticleInsight } from "../../lib/articleInsights";
import { AgentCaption, AgentInsightCards } from "./AgentInsights";
import { GOOD_TO_KNOW, type AgentInsights } from "../../lib/admin/insights";
import { useAgentInsights } from "../../lib/admin/useAgentInsights";
import { isNewPost } from "../../lib/home";
import { FOLLOW_EMAIL_HREF } from "../../lib/navigation";
import { emptyPosts } from "../../lib/emptyPosts";
import { postStatus } from "../../lib/statusLabel";
import { Select } from "@/components/ui/Select";
import { useNewSinceVisit, VisitLine, type NewSinceVisit } from "./VisitLine";
import { formatDay, formatMonth } from "../../lib/dates";
import { plural } from "../../lib/plural";
import CloseIcon from "../ui/CloseIcon";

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
const DENSITY_LABELS: [Density, string][] = DENSITIES.map((density) => [density, density === "compact" ? "Compact" : "Comfortable"]);
const SORT_LABELS: [Sort, string][] = [
  ["newest", "Newest"],
  ["oldest", "Oldest"],
  ["shortest", "Shortest"],
  ["longest", "Longest"],
];
/** Numbers, because T is light and dark on every page and G starts a jump. */
const VIEW_LABELS: [View, string, string][] = [
  ["list", "List", "1"],
  ["grid", "Grid", "2"],
  ["time", "Timeline", "3"],
];

const shortDate = (iso: string) => formatDay(iso);
const monthYear = (iso: string) => formatMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), "short");
const monthLong = (iso: string) => formatMonth(Number(iso.slice(0, 4)), Number(iso.slice(5, 7)), "long");
const NO_MONTHS = Array<number>(12).fill(0);
const MONTH_LETTERS = ["J", "F", "M", "A", "M", "J", "J", "A", "S", "O", "N", "D"];

function day(iso: string | null, format = shortDate): string {
  return iso ? format(iso) : "";
}

/** A post's topic as the page shows it: the record's label and colour, else the key itself. */
type TopicLookup = (key: string) => { key: string; label: string; color: string; start_here: string[] };

function topicLookup(topics: Topic[]): TopicLookup {
  const byKey = new Map(topics.map((t) => [t.key, t]));
  return (key) => {
    const topic = byKey.get(key);
    return { key, label: topic?.label ?? key, color: topicColor(key), start_here: topic?.start_here ?? [] };
  };
}

/**
 * Rewrites the address without asking the server: every post is already in the page and the filters are read from the
 * address, so asking again would only send the same page and hold the filter back until it came.
 */
const showAt = (href: string) => window.history.replaceState(null, "", href);

/** A link to another view of this page: a plain press shows it at once, one for a new tab or window is left to the browser. */
function ViewLink({ href, ...rest }: Omit<ComponentProps<typeof Link>, "href" | "onClick" | "prefetch"> & { href: string }) {
  return (
    <Link
      {...rest}
      href={href}
      prefetch={false}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        event.preventDefault();
        window.history.pushState(null, "", href);
        window.scrollTo({ top: 0, behavior: "instant" });
      }}
    />
  );
}

/**
 * The text in the page's find field. Typing filters the posts; the address follows once the reader pauses.
 *  */
function useFilterText(query: WritingQuery): [string, (value: string) => void] {
  const [text, setText] = useState(query.q);
  useEffect(() => {
    if (text.trim() === query.q) return;
    const timer = setTimeout(() => showAt(writingHref(query, { q: text.trim() })), 250);
    return () => clearTimeout(timer);
  }, [text, query]);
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
  ranked,
  featured,
  tagNotes,
  ownerInsights,
}: {
  posts: PostItem[];
  topics: Topic[];
  series: SeriesRecord[];
  popular: PopularPost[];
  /** The topics in the order of the numbered stack, for the phone's page of them. */
  ranked: RankedTopic[];
  /** Home's featured slugs, in order: the first few also lead this page. */
  featured: string[];
  /** The owner's description of each tag that has one, by tag. */
  tagNotes: Record<string, string>;
  /** The signed-in owner's insights about the site, already in the page; absent for everyone else. */
  ownerInsights?: AgentInsights;
}) {
  const query = parseWritingQuery(new URLSearchParams(useSearchParams().toString()));
  const history = useReadHistory();
  const saved = useSavedPosts();
  const reader: ReaderState = { history, saved };
  const lookup = topicLookup(topics);

  const selected = selectPosts(posts, query, reader);
  // Pins lead the first page of the list and grid; the timeline stays strictly chronological.
  const { pinned, rest } = query.view === "time" ? { pinned: [], rest: selected } : splitPinned(selected, featured);
  const page = paginate(rest, query.page);
  const fresh = useNewSinceVisit(rest, query.sort, pinned);
  const leading = query.page <= 1 ? pinned : [];
  const current = query.topic ? lookup(query.topic) : null;
  const go = (patch: Partial<WritingQuery>) => showAt(writingHref(query, patch));
  // "New" is the visitor's own clock, so it waits for the page to mount.
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => setNow(new Date()), []);
  const [text, setText] = useFilterText(query);
  const suggestions = useMemo(() => postSuggestions(posts), [posts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isTyping(e.target)) return;
      const view = VIEW_LABELS.find(([, , key]) => key === e.key)?.[0];
      if (view) showAt(writingHref(query, { view }));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [query]);

  return (
    <>
    <HeaderPlace tab="All articles" />
    <ArticlePages posts={posts} topics={topics} ranked={ranked} series={series} popular={popular} tagNotes={tagNotes} />
    <div className="ly-page wri-page">
      <WritingHead posts={posts} reader={reader} />
      <InsightsPanel posts={posts} series={series} history={history} lookup={lookup} ownerInsights={ownerInsights} />

      <div className="ly-lay rails-drawer">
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

        <div className="ly-cp" data-panel-main>
          <FilterBar query={query} lookup={lookup} go={go} />
          {query.tag && tagNotes[query.tag] && <p className="k-lede wri-tagnote">{tagNotes[query.tag]}</p>}

          {selected.length === 0 ? (
            <EmptyState
              {...emptyPosts(posts.length, query)}
              action={
                posts.length > 0 ? (
                  <Link className="k-btn xs" href="/writing">
                    Clear all
                  </Link>
                ) : undefined
              }
            />
          ) : query.view === "list" ? (
            <PostTable posts={page.items} pinned={leading} lookup={lookup} reader={reader} current={current} fresh={fresh} />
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

        <aside className="ly-rp" data-panel="right">
          <RecentlyRevised posts={posts} />
          {popular.length > 0 && <MostRead popular={popular} />}
          <Follow current={current} />
          <FestivalLayer />
        </aside>
      </div>

      <ActivityHeatmap posts={posts} query={query} lookup={lookup} shown={selected.length} go={go} />
    </div>
    </>
  );
}

function WritingHead({ posts, reader }: { posts: PostItem[]; reader: ReaderState }) {
  // Counted after mount: "this year" and the reader's history are the visitor's, not the server's.
  const [today, setToday] = useState<Date | null>(null);
  useEffect(() => setToday(new Date()), []);
  const tiles = writingTiles(posts, reader, today ?? new Date(0));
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
          <strong><RollIn value={tiles.posts} /></strong>
          {tiles.since && <small>since {day(tiles.since, monthYear)}</small>}
        </div>
        <div className="ly-tl">
          <em>Read</em>
          <strong>
            <RollIn value={tiles.read} /> <span>of {tiles.posts}</span>
          </strong>
          <small>{tiles.started} in progress</small>
        </div>
        <div className="ly-tl">
          <em>Saved</em>
          <strong><RollIn value={tiles.saved} /></strong>
          <small>for later</small>
        </div>
        <div className="ly-tl">
          <em>This year</em>
          <strong>{today ? <RollIn value={tiles.thisYear} /> : "–"}</strong>
          <small>{today ? `about ${Math.round(tiles.perMonth)} a month` : "\u00a0"}</small>
          {/* Empty bars hold their place: the tile is the tallest, and one that grew moved the whole page down. */}
          <TileBars counts={today ? lastTwelveMonths(posts, today) : NO_MONTHS} />
        </div>
      </div>
    </div>
  );
}

function readStates(slugs: string[], history: ReadHistory): PipState[] {
  return slugs.map((slug) => pipState(readPercent(history, slug)));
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
  const topicRows = [...postsByTopic.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0], "en"));
  const shownSeries = series.filter((s) => s.parts.length > 0);

  return (
    <aside className="ly-lp rail" data-panel="left" aria-label="Topics and series">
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
          {plural(shown, "post")}
        </div>
      </div>
      <div className="rail-list">
        <div className="rail-g">
          <div className="rail-gh">
            <span>Topics</span>
            <span>{topicRows.length}</span>
          </div>
          <ViewLink
            className={`rail-row${query.topic ? "" : " on"}`}
            href={writingHref(query, { topic: null })}
            style={{ "--c": "var(--acc)", "--i": 0 } as CSSProperties}
          >
            <span className="rail-top">
              <span className="rail-t">All articles</span>
              <span className="rail-m">{posts.length}</span>
            </span>
            <span className="rail-why">Every post and series part, newest first.</span>
            <ReadPips states={readStates(posts.map((p) => p.slug), history)} />
          </ViewLink>
          {topicRows.map(([key, topicPosts], i) => {
            const topic = lookup(key);
            return (
              <ViewLink
                key={key}
                className={`rail-row${query.topic === key ? " on" : ""}`}
                href={writingHref(query, { topic: key })}
                style={{ "--c": topic.color, "--i": i + 1 } as CSSProperties}
              >
                <span className="rail-top">
                  <span className="rail-t">{topic.label}</span>
                  <span className="rail-m">{topicPosts.length}</span>
                </span>
                {description.get(key) && <span className="rail-why">{description.get(key)}</span>}
                <ReadPips states={readStates(topicPosts.map((p) => p.slug), history)} />
              </ViewLink>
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
              const states = readStates(s.parts.map((p) => p.slug), history);
              return (
                <Link
                  key={s.slug}
                  className="rail-row"
                  href={`/series/${s.slug}`}
                  style={{ "--c": "var(--vio)" } as CSSProperties}
                >
                  <span className="rail-top">
                    <span className="rail-t">{s.name}</span>
                    <span className="rail-m">{s.parts.length}</span>
                  </span>
                  {s.description && <span className="rail-why">{s.description}</span>}
                  <ReadPips states={states} />
                </Link>
              );
            })}
          </div>
        )}
        <FestivalLayer />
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
  const comfort = useComfortPrefs();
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
            <CloseIcon size={14} />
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
            <button key={density} type="button" className={comfort.density === density ? "on" : ""} aria-pressed={comfort.density === density} onClick={() => writeComfortPrefs({ density })}>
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
  fresh,
}: {
  posts: PostItem[];
  /** Posts that lead the first page under their own "Pinned" heading. */
  pinned: PostItem[];
  lookup: TopicLookup;
  reader: ReaderState;
  current: ReturnType<TopicLookup> | null;
  fresh: NewSinceVisit | null;
}) {
  const changedSinceRead = useChangedSinceRead();
  const renderRow = (post: PostItem, i: number, pin: boolean) => {
    const percent = readPercent(reader.history, post.slug);
    const topicKey = deriveTopic(post.metadata);
    const topic = topicKey ? lookup(topicKey) : null;
    return (
      <Fragment key={post.slug}>
      <Reflow>
      <div className="k-tr wri-row" style={{ "--i": Math.min(i, 12) } as CSSProperties}>
        <SeenGlyph state={changedSinceRead(post.slug, post.changed) ? "updated" : percent >= READ_PERCENT ? "read" : percent > 0 ? "started" : "none"} />
        <span className="k-num">{day(post.date)}</span>
        <Link className="k-pt" href={postPath(post.slug)} data-vt-series={post.series?.name}>
          <span data-vt-title>{displayTitle(post.title)}</span>
          {post.summary && <small>{post.summary}</small>}
        </Link>
        <span>{topic && <TopicPill label={topic.label} color={topic.color} />}</span>
        <span className="tags wri-series">{seriesLabel(post)}</span>
        <span className="k-best">{post.reading_min} min</span>
        <SaveToggle slug={post.slug} saved={reader.saved.has(post.slug)} />
      </div>
      </Reflow>
      {fresh?.last === post.slug && <VisitLine words={fresh.words} />}
      </Fragment>
    );
  };
  return (
    <div className="k-tbl k-stag wri-table">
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
          <div className="k-tr grp wri-mo">
            <span>Pinned</span>
            <span>{pinned.length}</span>
          </div>
          {pinned.map((post, i) => renderRow(post, i, true))}
        </Fragment>
      )}
      {groupByMonth(posts).map(({ month, posts: monthPosts }) => (
        <Fragment key={month}>
          <div className="k-tr grp wri-mo">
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
          <Reflow key={post.slug}>
          <article className="k-pc k-lift" style={{ "--c": topic.color, "--i": i } as CSSProperties}>
            <Link className="cv" href={postPath(post.slug)} aria-label={post.title}>
              {topicKey && (
                <span className="bdg tp" style={{ "--c": topic.color } as CSSProperties}>
                  {topic.label}
                </span>
              )}
              <PostCover metadata={post.metadata} caption={glyph} />
            </Link>
            <h3>
              {pinnedSlugs.has(post.slug) && <span className="wri-pin">◆ Pinned</span>}
              <Link href={postPath(post.slug)} data-vt-series={post.series?.name}>{displayTitle(post.title)}</Link>
            </h3>
            {post.summary && <p>{post.summary}</p>}
            <div className="ft">
              <span>
                {day(post.date)} · {post.reading_min} min
              </span>
              {changedSinceRead(post.slug, post.changed) && <SeenGlyph state="updated" />}
              <span className="wri-series">{seriesLabel(post)}</span>
              {status && <StatusLabel kind={status.kind} percent={status.percent} />}
            </div>
            <FillBar kind="edge" fraction={readPercent(history, post.slug) / 100} />
          </article>
          </Reflow>
        );
      })}
    </div>
  );
}

function Timeline({ posts, lookup }: { posts: PostItem[]; lookup: TopicLookup }) {
  const byNewest = [...posts].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "", "en"));
  return (
    <div className="wri-tl k-stag">
      {groupByYear(byNewest).map(({ year, posts: yearPosts }) => (
        <section key={year} className="ly-pn wri-tl-year">
          <div className="wri-tl-h">
            <b>{year}</b>
            <span className="cap">
              {plural(yearPosts.length, "post")}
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
                  <span className="k-num">{day(post.date)}</span>
                  <i className="k-dot" style={{ "--c": lookup(deriveTopic(post.metadata)).color } as CSSProperties} />
                  <span className="wri-tl-t">{displayTitle(post.title)}</span>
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
      {page > 1 ? <ViewLink href={writingHref(query, { page: page - 1 })} aria-label="Previous page">←</ViewLink> : <span className="dis">←</span>}
      {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
        <ViewLink key={n} className={n === page ? "on" : undefined} href={writingHref(query, { page: n })} aria-current={n === page ? "page" : undefined}>
          {n}
        </ViewLink>
      ))}
      {page < pages ? <ViewLink href={writingHref(query, { page: page + 1 })} aria-label="Next page">→</ViewLink> : <span className="dis">→</span>}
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
              <SeenGlyph state="updated" />
              <span className="wri-tl-t" data-vt-title>{displayTitle(post.title)}</span>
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
 * (`components/writing/AgentInsights`, AGENT-PLAN §38), which come with the page; every other visitor sees insights from
 * their own reading history (`lib/articleInsights`), worked out in the browser after mount. Until then the cards a new
 * reader would get are in place but not visible, so the posts below do not move when the real ones appear.
 */
function InsightsPanel({ posts, series, history, lookup, ownerInsights }: { posts: PostItem[]; series: SeriesRecord[]; history: ReadHistory; lookup: TopicLookup; ownerInsights?: AgentInsights }) {
  const agent = useAgentInsights("articles", { drawn: ownerInsights });
  const known = agent.state.mode === "reader";
  const insights: ArticleInsight[] = agent.state.mode === "agent" ? [] : articleInsights(posts, series, history, { labelOf: (key) => lookup(key).label, today: known ? new Date() : null });
  return (
    <section className="ly-pn wri-ins" aria-label="Insights">
      <h5 className="ly-pnh">
        <span>Insights</span>
        {agent.state.mode === "agent" ? (
          <AgentCaption fetchedAt={agent.state.fetchedAt} busy={agent.state.busy} onRefresh={() => agent.reload(true)} />
        ) : (
          <span className="wri-cap">Your reading stays on this device</span>
        )}
      </h5>
      {agent.state.mode === "agent" ? (
        <AgentInsightCards data={agent.state.data} pending={agent.pending} onAct={(insight) => void agent.answer(insight, "acted")} onDefer={agent.defer} onUndo={agent.undo} />
      ) : (
        <div className="wri-ins-grid" data-waiting={known ? undefined : ""}>
          {insights.map((insight) => (
            <article key={insight.key} className="wri-ins-card" style={{ "--c": insight.topic ? topicColor(insight.topic) : "var(--acc)" } as CSSProperties}>
              <span className="kind">
                <i aria-hidden="true" />
                {INSIGHT_KINDS[insight.kind]}
                {insight.calm && <em>{GOOD_TO_KNOW}</em>}
              </span>
              <b>{insight.headline}</b>
              <span className="why">{insight.evidence}</span>
              <div className="ins-acts">
                <Link className="ins-go" href={insight.action.href}>
                  {insight.action.label}
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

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
            `${plural(total, "post")} in the last year · pick a week to filter`
          ) : (
            "\u00a0"
          )}
        </span>
      </h5>
      <div className="wri-heat-grid">
        {grid.map((week, column) => {
          const start = week[0].date;
          const count = week.reduce((sum, cell) => sum + cell.count, 0);
          return (
            <button
              key={start}
              type="button"
              className={`wri-heat-wk${query.week === start ? " on" : ""}`}
              style={{ "--wk": column } as CSSProperties}
              disabled={count === 0}
              aria-pressed={query.week === start}
              aria-label={`${weekRange(start)}: ${plural(count, "post")}`}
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
          <Link key={item.slug} className="wri-mr" href={item.href} style={{ "--c": topicColor(item.topic ?? undefined) } as CSSProperties}>
            <RankNumber rank={item.rank} large />
            <span className="wri-mr-b">
              <h5>{item.title}</h5>
              <Meter label={plural(item.views, "read")} fraction={item.share} />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function Follow({ current }: { current: ReturnType<TopicLookup> | null }) {
  const feed = current ? `${BROWSER_API}/topics/${encodeURIComponent(current.key)}.xml` : `${BROWSER_API}/feed.xml`;
  return (
    <section className="ly-pn">
      <h5 className="ly-pnh">
        <span>Follow {current?.label ?? "the writing"}</span>
      </h5>
      <div className="wri-follow">
        <Link className="k-btn go xs" href={FOLLOW_EMAIL_HREF}>
          Subscribe
        </Link>
        <a className="k-btn xs" href={feed}>
          {current ? `${current.key}.xml` : "feed.xml"}
        </a>
      </div>
    </section>
  );
}
