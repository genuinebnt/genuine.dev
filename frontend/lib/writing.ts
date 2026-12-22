/**
 * The Writing page (board `Writing`): which posts show, in what order, and the
 * numbers around them. Every filter lives in the URL so a filtered view is a link.
 * Pure, so the page and the tests share one definition.
 */

import type { PostItem } from "./api";
import { postTags } from "./metadata";
import { READ_PERCENT, type ReadHistory } from "./readHistory";
import { deriveTopic } from "./topic";

export const READ_STATES = ["all", "unread", "started", "read", "saved"] as const;
export type ReadState = (typeof READ_STATES)[number];

/** Reading time buckets: under 8 minutes, any, 15 minutes or more. */
export const LENGTHS = ["short", "any", "long"] as const;
export type Length = (typeof LENGTHS)[number];
const SHORT_UNDER_MIN = 8;
const LONG_FROM_MIN = 15;

export const SORTS = ["newest", "oldest", "shortest", "longest"] as const;
export type Sort = (typeof SORTS)[number];

export const VIEWS = ["list", "grid", "time"] as const;
export type View = (typeof VIEWS)[number];

/** Whether a post stands alone or is a part of a series. */
export const KINDS = ["all", "series", "standalone"] as const;
export type Kind = (typeof KINDS)[number];

/** Row height in the list: comfortable shows summaries, compact fits more posts on screen. */

export const PER_PAGE = 10;

export type WritingQuery = {
  topic: string | null;
  tag: string | null;
  /** Free text, matched against title, summary and tags. */
  q: string;
  state: ReadState;
  length: Length;
  sort: Sort;
  view: View;
  kind: Kind;
  /** The Monday (`YYYY-MM-DD`) of one publishing-activity week picked in the heatmap; only that week's posts show. */
  week: string | null;
  /** 1-based. */
  page: number;
};

export const DEFAULT_QUERY: WritingQuery = {
  topic: null,
  tag: null,
  q: "",
  state: "all",
  length: "any",
  sort: "newest",
  view: "list",
  kind: "all",
  week: null,
  page: 1,
};

/** What the reader has done, from their own browser. */
export type ReaderState = { history: ReadHistory; saved: ReadonlySet<string> };

function oneOf<T extends string>(options: readonly T[], value: string | null, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
}

const DAY_MS = 86_400_000;

/** A `YYYY-MM-DD` that is a real day, or null: what a hand-edited address may hold in `week`. */
function weekStart(value: string | null): string | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  return Number.isNaN(Date.parse(`${value}T00:00:00Z`)) ? null : value;
}

/** The last day (`YYYY-MM-DD`) of the week that starts on `start`. */
export function weekEnd(start: string): string {
  return new Date(Date.parse(`${start}T00:00:00Z`) + 6 * DAY_MS).toISOString().slice(0, 10);
}

export function parseWritingQuery(params: URLSearchParams): WritingQuery {
  const page = Number(params.get("page"));
  return {
    topic: params.get("topic")?.toLowerCase() || null,
    tag: params.get("tag") || null,
    q: params.get("q")?.trim() ?? "",
    state: oneOf(READ_STATES, params.get("state"), DEFAULT_QUERY.state),
    length: oneOf(LENGTHS, params.get("length"), DEFAULT_QUERY.length),
    sort: oneOf(SORTS, params.get("sort"), DEFAULT_QUERY.sort),
    view: oneOf(VIEWS, params.get("view"), DEFAULT_QUERY.view),
    kind: oneOf(KINDS, params.get("kind"), DEFAULT_QUERY.kind),
    week: weekStart(params.get("week")),
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}

/**
 * The `/writing` address for `query` changed by `patch`. Changing anything but the
 * page or the view goes back to page 1, so a narrower filter never lands past its end.
 * Defaults are left out, so the plain page stays `/writing`.
 */
export function writingHref(query: WritingQuery, patch: Partial<WritingQuery>): string {
  const keepsPage = Object.keys(patch).every((key) => key === "page" || key === "view");
  const next: WritingQuery = { ...query, ...(keepsPage ? {} : { page: 1 }), ...patch };
  const params = new URLSearchParams();
  for (const key of Object.keys(DEFAULT_QUERY) as (keyof WritingQuery)[]) {
    const value = next[key];
    if (value !== DEFAULT_QUERY[key] && value !== "" && value !== null) params.set(key, String(value));
  }
  const search = params.toString();
  return search ? `/writing?${search}` : "/writing";
}

export function readPercent(history: ReadHistory, slug: string): number {
  return history[slug]?.percent ?? 0;
}

function matchesState(post: PostItem, state: ReadState, reader: ReaderState): boolean {
  const percent = readPercent(reader.history, post.slug);
  switch (state) {
    case "all":
      return true;
    case "unread":
      return percent === 0;
    case "started":
      return percent > 0 && percent < READ_PERCENT;
    case "read":
      return percent >= READ_PERCENT;
    case "saved":
      return reader.saved.has(post.slug);
  }
}

function matchesLength(post: PostItem, length: Length): boolean {
  if (length === "short") return post.reading_min < SHORT_UNDER_MIN;
  if (length === "long") return post.reading_min >= LONG_FROM_MIN;
  return true;
}

function matchesText(post: PostItem, q: string): boolean {
  if (!q) return true;
  const needle = q.toLowerCase();
  return [post.title, post.summary ?? "", ...postTags(post.metadata)].some((field) =>
    field.toLowerCase().includes(needle),
  );
}

function matchesWeek(post: PostItem, week: string | null): boolean {
  if (!week) return true;
  return post.date !== null && post.date >= week && post.date <= weekEnd(week);
}

function matchesKind(post: PostItem, kind: Kind): boolean {
  if (kind === "all") return true;
  return kind === "series" ? Boolean(post.series) : !post.series;
}

const byDate = (a: PostItem, b: PostItem) => (a.date ?? "").localeCompare(b.date ?? "");

const COMPARE: Record<Sort, (a: PostItem, b: PostItem) => number> = {
  newest: (a, b) => byDate(b, a),
  oldest: byDate,
  shortest: (a, b) => a.reading_min - b.reading_min || byDate(b, a),
  longest: (a, b) => b.reading_min - a.reading_min || byDate(b, a),
};

/** The posts `query` selects, in its order. */
export function selectPosts(posts: PostItem[], query: WritingQuery, reader: ReaderState): PostItem[] {
  return posts
    .filter(
      (post) =>
        (!query.topic || deriveTopic(post.metadata) === query.topic) &&
        (!query.tag || postTags(post.metadata).some((tag) => tag.toLowerCase() === query.tag?.toLowerCase())) &&
        matchesText(post, query.q) &&
        matchesState(post, query.state, reader) &&
        matchesLength(post, query.length) &&
        matchesKind(post, query.kind) &&
        matchesWeek(post, query.week),
    )
    .sort(COMPARE[query.sort]);
}

/** How many of Home's featured articles also lead the Writing page. */
export const PINNED_ON_WRITING = 3;

/**
 * The posts to lead with and the rest. Pinned posts are the first [`PINNED_ON_WRITING`] of Home's
 * featured list, in that order, and only those the current filters still select (an unpublished
 * post is no longer in the list at all, so it can never be pinned).
 */
export function splitPinned(selected: PostItem[], featured: string[]): { pinned: PostItem[]; rest: PostItem[] } {
  const wanted = featured.slice(0, PINNED_ON_WRITING);
  const pinned = wanted.flatMap((slug) => selected.find((post) => post.slug === slug) ?? []);
  const pinnedSlugs = new Set(pinned.map((post) => post.slug));
  return { pinned, rest: selected.filter((post) => !pinnedSlugs.has(post.slug)) };
}

export type Page<T> = { items: T[]; page: number; pages: number; from: number; to: number; total: number };

/** One page of `items`; a page past the end shows the last one. */
export function paginate<T>(items: T[], page: number, perPage = PER_PAGE): Page<T> {
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * perPage;
  const shown = items.slice(start, start + perPage);
  return {
    items: shown,
    page: current,
    pages,
    from: shown.length ? start + 1 : 0,
    to: start + shown.length,
    total: items.length,
  };
}

/**
 * `posts` cut where a new page of the list they belong to begins. `first` is the place of the first one in that list;
 * a run that opens a later page has that page's first place in `opens`.
 */
export function runsByPage<T>(posts: T[], first: number, perPage = PER_PAGE): { opens: number | null; posts: T[] }[] {
  const runs: { opens: number | null; posts: T[] }[] = [];
  posts.forEach((post, i) => {
    const at = first + i;
    const opens = at > 0 && at % perPage === 0;
    if (opens || i === 0) runs.push({ opens: opens ? at : null, posts: [] });
    runs[runs.length - 1].posts.push(post);
  });
  return runs;
}

/** Runs of consecutive posts from the same year, in the order given. */
export function groupByYear(posts: PostItem[]): { year: string; posts: PostItem[] }[] {
  const groups: { year: string; posts: PostItem[] }[] = [];
  for (const post of posts) {
    const year = post.date?.slice(0, 4) ?? "Undated";
    const last = groups[groups.length - 1];
    if (last?.year === year) last.posts.push(post);
    else groups.push({ year, posts: [post] });
  }
  return groups;
}

/** Posts per calendar month, January first. */
export function monthCounts(posts: PostItem[]): number[] {
  const counts = new Array<number>(12).fill(0);
  for (const post of posts) {
    const month = Number(post.date?.slice(5, 7));
    if (month >= 1 && month <= 12) counts[month - 1] += 1;
  }
  return counts;
}

/** Posts in each of the 12 months up to and including `today`'s, oldest first. */
export function lastTwelveMonths(posts: PostItem[], today: Date): number[] {
  const counts = new Array<number>(12).fill(0);
  const todayIndex = today.getUTCFullYear() * 12 + today.getUTCMonth();
  for (const post of posts) {
    if (!post.date) continue;
    const behind = todayIndex - (Number(post.date.slice(0, 4)) * 12 + Number(post.date.slice(5, 7)) - 1);
    if (behind >= 0 && behind < 12) counts[11 - behind] += 1;
  }
  return counts;
}

export type WritingTiles = {
  posts: number;
  /** `YYYY-MM-DD` of the oldest post, or null with none. */
  since: string | null;
  read: number;
  started: number;
  saved: number;
  thisYear: number;
  /** Posts per month this year, over the months elapsed. */
  perMonth: number;
};

/** The head tiles, over every post (not the filtered ones). */
export function writingTiles(posts: PostItem[], reader: ReaderState, today: Date): WritingTiles {
  const year = String(today.getUTCFullYear());
  const dates = posts.flatMap((post) => (post.date ? [post.date] : [])).sort();
  const percents = posts.map((post) => readPercent(reader.history, post.slug));
  const read = percents.filter((percent) => percent >= READ_PERCENT).length;
  const thisYear = dates.filter((date) => date.startsWith(year)).length;
  return {
    posts: posts.length,
    since: dates[0] ?? null,
    read,
    started: percents.filter((percent) => percent > 0 && percent < READ_PERCENT).length,
    saved: posts.filter((post) => reader.saved.has(post.slug)).length,
    thisYear,
    perMonth: thisYear / (today.getUTCMonth() + 1),
  };
}

/** Runs of consecutive posts from the same month (`2026-11`), in the order given. */
export function groupByMonth(posts: PostItem[]): { month: string; posts: PostItem[] }[] {
  const groups: { month: string; posts: PostItem[] }[] = [];
  for (const post of posts) {
    const month = post.date?.slice(0, 7) ?? "undated";
    const last = groups[groups.length - 1];
    if (last?.month === month) last.posts.push(post);
    else groups.push({ month, posts: [post] });
  }
  return groups;
}

export const HEATMAP_WEEKS = 53;

/** One day of the heatmap: its posts, and the topic most of them are in (null with none or an unfiled one). */
export type HeatCell = { date: string; count: number; topic: string | null };

/**
 * Publishing activity for the year up to `today`: one column per week (Monday first),
 * seven days each, the last column holding today. Days after today are left out so
 * the grid ends where the writing does.
 */
export function activityGrid(posts: PostItem[], today: Date): HeatCell[][] {
  const perDay = new Map<string, PostItem[]>();
  for (const post of posts) if (post.date) perDay.set(post.date, [...(perDay.get(post.date) ?? []), post]);
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const mondayOffset = (new Date(end).getUTCDay() + 6) % 7;
  const start = end - mondayOffset * DAY_MS - (HEATMAP_WEEKS - 1) * 7 * DAY_MS;
  return Array.from({ length: HEATMAP_WEEKS }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => start + (week * 7 + weekday) * DAY_MS)
      .filter((time) => time <= end)
      .map((time) => {
        const date = new Date(time).toISOString().slice(0, 10);
        const published = perDay.get(date) ?? [];
        return { date, count: published.length, topic: commonestTopic(published) };
      }),
  );
}

/** The topic most of `posts` are in; the first one wins a tie. */
function commonestTopic(posts: PostItem[]): string | null {
  const counts = new Map<string, number>();
  for (const post of posts) {
    const topic = deriveTopic(post.metadata);
    if (topic) counts.set(topic, (counts.get(topic) ?? 0) + 1);
  }
  let best: string | null = null;
  for (const [topic, count] of counts) if (best === null || count > (counts.get(best) ?? 0)) best = topic;
  return best;
}

/** Posts published inside the grid, so its caption can say how many it shows. */
export function activityTotal(grid: HeatCell[][]): number {
  return grid.reduce((sum, week) => sum + week.reduce((inner, cell) => inner + cell.count, 0), 0);
}

/** Posts with a "what changed" note, newest note first: what was revised, not what is new. */
export function recentlyRevised(posts: PostItem[], limit = 3): PostItem[] {
  return posts
    .filter((post) => post.changed)
    .sort((a, b) => (b.changed ?? "").localeCompare(a.changed ?? ""))
    .slice(0, limit);
}

/** "3h 12m", "45m": reading time as the Articles page's stats print it. */
export function formatHoursMinutes(minutes: number): string {
  const whole = Math.max(0, Math.round(minutes));
  const hours = Math.floor(whole / 60);
  return hours === 0 ? `${whole}m` : `${hours}h ${String(whole % 60).padStart(2, "0")}m`;
}

/** The three numbers under the Articles title: every post, how many this reader finished, and the minutes those took. */
export function readingStats(posts: PostItem[], history: ReadHistory): { posts: number; read: number; readMinutes: number } {
  const finished = posts.filter((post) => readPercent(history, post.slug) >= READ_PERCENT);
  return { posts: posts.length, read: finished.length, readMinutes: finished.reduce((sum, post) => sum + post.reading_min, 0) };
}

/**
 * How many documents this reader touched in each of the last `weeks` weeks (Monday first), oldest week first,
 * the last one holding `today`. `touched` are epoch milliseconds from the reader's own history.
 */
export function weeklyActivity(touched: number[], today: Date, weeks = 26): number[] {
  const dayMs = 86_400_000;
  const end = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate());
  const thisMonday = end - ((new Date(end).getUTCDay() + 6) % 7) * dayMs;
  const counts = new Array<number>(weeks).fill(0);
  for (const time of touched) {
    if (time >= end + dayMs) continue;
    const weeksAgo = time >= thisMonday ? 0 : Math.ceil((thisMonday - time) / (7 * dayMs));
    if (weeksAgo < weeks) counts[weeks - 1 - weeksAgo] += 1;
  }
  return counts;
}

/** Shade 0-3 for a week's count in the strip: none, one, two or three, then more. */
export function heatLevel(count: number): 0 | 1 | 2 | 3 {
  return count <= 0 ? 0 : count === 1 ? 1 : count === 2 ? 2 : 3;
}
