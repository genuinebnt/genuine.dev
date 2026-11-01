/**
 * The Writing page (board `Writing`): which posts show, in what order, and the
 * numbers around them. Every filter lives in the URL so a filtered view is a link.
 * Pure, so the page and the tests share one definition.
 */

import type { PostItem } from "./api";
import { postTags } from "./metadata";
import { READ_PERCENT, type ReadHistory } from "./readHistory";
import { deriveTopic, type Topic } from "./topic";
import { startHere } from "./topicPage";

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
  page: 1,
};

/** What the reader has done, from their own browser. */
export type ReaderState = { history: ReadHistory; saved: ReadonlySet<string> };

function oneOf<T extends string>(options: readonly T[], value: string | null, fallback: T): T {
  return options.find((option) => option === value) ?? fallback;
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
        matchesLength(post, query.length),
    )
    .sort(COMPARE[query.sort]);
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

export type WritingTiles = {
  posts: number;
  /** `YYYY-MM-DD` of the oldest post, or null with none. */
  since: string | null;
  read: number;
  readShare: number;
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
    readShare: posts.length ? read / posts.length : 0,
    started: percents.filter((percent) => percent > 0 && percent < READ_PERCENT).length,
    saved: posts.filter((post) => reader.saved.has(post.slug)).length,
    thisYear,
    perMonth: thisYear / (today.getUTCMonth() + 1),
  };
}

/** The tag most posts in `posts` carry, for a rail row's hint. */
export function commonestTag(posts: PostItem[]): string | null {
  const counts = new Map<string, number>();
  for (const post of posts) for (const tag of postTags(post.metadata)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  let best: string | null = null;
  for (const [tag, count] of counts) if (best === null || count > (counts.get(best) ?? 0)) best = tag;
  return best;
}

export type StartStep = { post: PostItem; state: "done" | "next" | "later" };

/**
 * The "Start here" path with the reader's place in it: the topic's owner-picked posts
 * (the same choice as the topic page), or with no topic the first posts written. The
 * first one not yet read is marked next.
 */
export function startHerePath(posts: PostItem[], topic: Pick<Topic, "key" | "start_here"> | null, history: ReadHistory): StartStep[] {
  const inScope = topic ? posts.filter((post) => deriveTopic(post.metadata) === topic.key) : posts;
  let nextMarked = false;
  return startHere(inScope, topic?.start_here ?? []).map((post) => {
    if (readPercent(history, post.slug) >= READ_PERCENT) return { post, state: "done" };
    if (nextMarked) return { post, state: "later" };
    nextMarked = true;
    return { post, state: "next" };
  });
}
