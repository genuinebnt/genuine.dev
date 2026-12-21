import type { PostItem } from "./api";
import { deriveTopic } from "./topic";
import { formatDay, monthName as monthNameOf } from "./dates";

/**
 * The Home page's derived numbers (docs/redesign Main board), as pure functions of the
 * published posts, so the page components only lay them out. What depends on the reader's
 * own history is in `./homeProgress`, which the server-rendered parts don't import.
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

/** "Articles since 2024 · last post 3 days ago", or null before the first dated post. */
export function writingSinceLine(posts: PostItem[], now: Date): string | null {
  const dates = posts.map((p) => p.date).filter((d): d is string => d !== null).sort();
  if (dates.length === 0) return null;
  const first = new Date(dates[0]).getUTCFullYear();
  return `Articles since ${first} · last post ${relativeDays(dates[dates.length - 1], now)}`;
}

export function postsInYear(posts: PostItem[], year: number): PostItem[] {
  return posts.filter((p) => p.date !== null && new Date(p.date).getUTCFullYear() === year);
}

/** Cards in the featured row: one lead and three beside it. */
export const HOME_FEATURED_SLOTS = 4;

/** A card in the featured row and whether the owner picked it or Home filled the gap. */
export type FeaturedSlot = { post: PostItem; picked: boolean };

/**
 * The featured row as Home shows it: the owner's picks in the order they arranged
 * (`order`, Settings → Featured), the first being the lead. With fewer than four published
 * picks the rest is filled from the newest unpicked posts, so the row never shows a gap.
 */
export function featuredSlots(posts: PostItem[], order: string[]): FeaturedSlot[] {
  const bySlug = new Map(posts.map((p) => [p.slug, p]));
  const picks = [...new Set(order)].flatMap((slug) => bySlug.get(slug) ?? []);
  const pickedSlugs = new Set(picks.map((p) => p.slug));
  const fillers = newestFirst(posts).filter((p) => !pickedSlugs.has(p.slug));
  return [
    ...picks.map((post) => ({ post, picked: true })),
    ...fillers.map((post) => ({ post, picked: false })),
  ].slice(0, HOME_FEATURED_SLOTS);
}

export function featuredRow(posts: PostItem[], order: string[]): { lead: PostItem; side: PostItem[] } | null {
  const slots = featuredSlots(posts, order);
  if (slots.length === 0) return null;
  return { lead: slots[0].post, side: slots.slice(1).map((slot) => slot.post) };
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

/**
 * A series card's caption: each part's label in reading order, then the planned parts
 * marked "(soon)" — "queue → reclaim → ordering → (soon) A Treiber stack". A part without
 * a label is named by its number.
 */
export function seriesCaption(series: {
  parts: { part: number; label: string | null }[];
  planned_parts: string[];
}): string {
  return [
    ...series.parts.map((p) => p.label ?? `part ${p.part}`),
    ...series.planned_parts.map((title) => `(soon) ${title}`),
  ].join(" → ");
}

/** "29 Oct": the date as the Home cards print it, in the owner's date style. */
export function shortDate(date: string | null): string {
  if (!date) return "";
  return formatDay(date);
}

/** "1 post" / "14 posts". */
export function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? "" : "s"}`;
}

/** The lead story's reader response, shown under it. */
export type LeadStats = { likes: number; comments: number };

const NEW_POST_DAYS = 14;

/** Whether a post was published in the last two weeks: the label an unread post carries until it is no longer news. */
export function isNewPost(date: string | null, now: Date): boolean {
  if (!date) return false;
  return (now.getTime() - new Date(date).getTime()) / DAY_MS < NEW_POST_DAYS;
}
