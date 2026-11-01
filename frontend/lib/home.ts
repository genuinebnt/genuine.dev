import type { PostItem } from "./api";
import { isFeatured } from "./metadata";
import { deriveTopic } from "./topic";

/**
 * The Home page's derived numbers (docs/redesign Main board), as pure functions of the
 * published posts and the reader's own state, so the page components only lay them out.
 */

const DAY_MS = 86_400_000;

/** Posts newest first; undated posts sort last. */
export function newestFirst(posts: PostItem[]): PostItem[] {
  return [...posts].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
}

/** How long ago, in the words the eyebrow uses: "today", "yesterday", "3 days ago", "2 weeks ago". */
export function relativeDays(date: string, now: Date): string {
  const days = Math.max(0, Math.floor((startOfDay(now) - startOfDay(new Date(date))) / DAY_MS));
  if (days === 0) return "today";
  if (days === 1) return "yesterday";
  if (days < 14) return `${days} days ago`;
  if (days < 60) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

function startOfDay(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

/** "Writing since 2024 · last post 3 days ago", or null before the first dated post. */
export function writingSinceLine(posts: PostItem[], now: Date): string | null {
  const dates = posts.map((p) => p.date).filter((d): d is string => d !== null).sort();
  if (dates.length === 0) return null;
  const first = new Date(dates[0]).getUTCFullYear();
  return `Writing since ${first} · last post ${relativeDays(dates[dates.length - 1], now)}`;
}

export function postsInYear(posts: PostItem[], year: number): PostItem[] {
  return posts.filter((p) => p.date !== null && new Date(p.date).getUTCFullYear() === year);
}

/**
 * The featured row: the owner's pinned posts (`metadata.featured`), newest first. The lead
 * is the newest pin; the side holds the next three. With fewer than four pins the side is
 * filled from the newest unpinned posts, so the row never shows a gap.
 */
export function featuredRow(posts: PostItem[]): { lead: PostItem; side: PostItem[] } | null {
  const sorted = newestFirst(posts);
  const pinned = sorted.filter((p) => isFeatured(p.metadata));
  const rest = sorted.filter((p) => !isFeatured(p.metadata));
  const row = [...pinned, ...rest].slice(0, 4);
  if (row.length === 0) return null;
  return { lead: row[0], side: row.slice(1) };
}

export const WEEKS_IN_YEAR = 53;

/**
 * Posts per week of `year` as the density strip's opacity, 0–90: the busiest week is 90
 * (the board's strongest cell), an empty week 0.
 */
export function weeklyDensity(posts: PostItem[], year: number): number[] {
  const counts = new Array<number>(WEEKS_IN_YEAR).fill(0);
  const jan1 = Date.UTC(year, 0, 1);
  for (const post of postsInYear(posts, year)) {
    const week = Math.min(WEEKS_IN_YEAR - 1, Math.floor((startOfDay(new Date(post.date!)) - jan1) / (7 * DAY_MS)));
    counts[week] += 1;
  }
  const busiest = Math.max(...counts);
  return counts.map((n) => (busiest === 0 ? 0 : Math.round((n / busiest) * 90)));
}

export type TopicCount = { key: string; count: number };

/** Topics in use, most posts first (ties alphabetical). */
export function topicCounts(posts: PostItem[]): TopicCount[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    const key = deriveTopic(post.metadata);
    if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key));
}

export const POST_SORTS = ["newest", "oldest", "shortest", "longest"] as const;
export type PostSort = (typeof POST_SORTS)[number];

export const SORT_LABELS: Record<PostSort, string> = {
  newest: "Newest",
  oldest: "Oldest",
  shortest: "Shortest read",
  longest: "Longest read",
};

export type PostFilter = { query: string; topic: string | null; sort: PostSort };

/**
 * The Latest section's filter: a case-insensitive match on title, summary, tags or the
 * post's code glyph, narrowed to one topic, then sorted.
 */
export function filterPosts(posts: PostItem[], filter: PostFilter): PostItem[] {
  const needle = filter.query.trim().toLowerCase();
  const matching = posts.filter((post) => {
    if (filter.topic && deriveTopic(post.metadata) !== filter.topic) return false;
    if (!needle) return true;
    const tags = Array.isArray(post.metadata?.tags) ? (post.metadata.tags as unknown[]) : [];
    const glyph = typeof post.metadata?.glyph === "string" ? post.metadata.glyph : "";
    return [post.title, post.summary ?? "", glyph, ...tags.map(String)].some((field) =>
      field.toLowerCase().includes(needle),
    );
  });
  return sortPosts(matching, filter.sort);
}

function sortPosts(posts: PostItem[], sort: PostSort): PostItem[] {
  switch (sort) {
    case "newest":
      return newestFirst(posts);
    case "oldest":
      return newestFirst(posts).reverse();
    case "shortest":
      return [...posts].sort((a, b) => a.reading_min - b.reading_min);
    case "longest":
      return [...posts].sort((a, b) => b.reading_min - a.reading_min);
  }
}

/** Minutes still to read at `percent` through a post of `readingMin` minutes. */
export function minutesLeft(readingMin: number, percent: number): number {
  return Math.ceil(readingMin * (1 - percent / 100));
}

/** A post counts as read from this share of it on (lib/readHistory.ts uses the same line). */
export const READ_PERCENT = 90;

export type PartState = "read" | "current" | "unread" | "planned";

export type SeriesStage = {
  phase: "done" | "reading" | "ahead";
  read: number;
  total: number;
  minutesLeft: number;
  /** One per published part, then one per planned part. */
  parts: PartState[];
};

/**
 * Where this reader is in a series: finished, reading (the first unread part is current),
 * or not started. `percentOf` is the reader's progress through a part, null if never opened.
 */
export function seriesStage(
  series: { parts: { slug: string; reading_min: number }[]; planned_parts: string[] },
  percentOf: (slug: string) => number | null,
): SeriesStage {
  const isRead = series.parts.map((p) => (percentOf(p.slug) ?? 0) >= READ_PERCENT);
  const read = isRead.filter(Boolean).length;
  const started = series.parts.some((p) => percentOf(p.slug) !== null);
  const total = series.parts.length;
  const phase = total > 0 && read === total ? "done" : started ? "reading" : "ahead";
  const current = phase === "reading" ? isRead.indexOf(false) : -1;
  const minutes = series.parts.reduce(
    (sum, p, i) => sum + (isRead[i] ? 0 : minutesLeft(p.reading_min, percentOf(p.slug) ?? 0)),
    0,
  );
  const parts: PartState[] = [
    ...isRead.map((r, i): PartState => (r ? "read" : i === current ? "current" : "unread")),
    ...series.planned_parts.map((): PartState => "planned"),
  ];
  return { phase, read, total, minutesLeft: minutes, parts };
}

/** "Oct 29": the date as the Home cards print it. */
export function shortDate(date: string | null): string {
  if (!date) return "";
  return new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

/** "1 post" / "14 posts". */
export function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

export type ContinueItem =
  | { kind: "post"; slug: string; percent: number }
  | { kind: "next"; slug: string; seriesName: string; part: number; total: number };

/**
 * The continue strip: posts this reader started and hasn't finished (newest first), then the
 * next unread part of each series they're partway through, up to `limit` items.
 */
export function continueItems(
  started: { slug: string; percent: number }[],
  series: { name: string; parts: { slug: string; part: number }[] }[],
  percentOf: (slug: string) => number | null,
  limit: number,
): ContinueItem[] {
  const items: ContinueItem[] = started.map((s) => ({ kind: "post", slug: s.slug, percent: s.percent }));
  const listed = new Set(items.map((i) => i.slug));
  for (const s of series) {
    const anyRead = s.parts.some((p) => (percentOf(p.slug) ?? 0) >= READ_PERCENT);
    const next = s.parts.find((p) => (percentOf(p.slug) ?? 0) < READ_PERCENT);
    if (!anyRead || !next || listed.has(next.slug)) continue;
    items.push({ kind: "next", slug: next.slug, seriesName: s.name, part: next.part, total: s.parts.length });
    listed.add(next.slug);
  }
  return items.slice(0, limit);
}

/** The lead story's reader response, shown under it. */
export type LeadStats = { likes: number; comments: number };
