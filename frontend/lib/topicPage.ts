import type { PostItem } from "./api";
import { postTags } from "./metadata";
import type { SeriesRecord } from "./series";
import { deriveTopic, topicColor, type Topic } from "./topic";
import { formatDay, DAY_MS } from "./dates";

/**
 * The Topic page's model (board `Topic`): the rail of topics, one topic's posts with
 * its tags as filters, a start-here path and the series that touch it. Pure, so the
 * page stays a view and the rules are unit-tested.
 */

/** A topic in the rail: its record plus what the corpus says about it. */
export type TopicRailEntry = {
  key: string;
  label: string;
  color: string;
  description: string;
  count: number;
  /** Share of all posts, 0–100: the width of the rule under the title. */
  share: number;
  /** The topic's most-used tag, shown as its pill. */
  topTag: string | null;
  tags: string[];
  slugs: string[];
};

export type TopicPost = {
  slug: string;
  title: string;
  summary: string | null;
  date: string | null;
  readingMin: number;
  tags: string[];
};

export type TagCount = { tag: string; count: number };

/** A part of a series as the topic page's track draws it. */
export type TopicSeriesPart = { slug: string; number: number; name: string; readingMin: number; tags: string[] };

export type TopicSeries = { slug: string; name: string; slugs: string[]; parts: TopicSeriesPart[] };

export const START_HERE_LENGTH = 3;

function byNewest(a: { date: string | null }, b: { date: string | null }): number {
  return (b.date ?? "").localeCompare(a.date ?? "", "en");
}

// A topic's own key as a tag ("rust" on every Rust post) filters nothing, so it is dropped.
function toTopicPost(post: PostItem, key: string): TopicPost {
  return {
    slug: post.slug,
    title: post.title,
    summary: post.summary,
    date: post.date,
    readingMin: post.reading_min,
    tags: postTags(post.metadata).filter((tag) => tag !== key),
  };
}

/** A topic's posts, newest first. */
export function postsInTopic(posts: PostItem[], key: string): TopicPost[] {
  return posts.filter((post) => deriveTopic(post.metadata) === key).map((post) => toTopicPost(post, key)).sort(byNewest);
}

/** Tags across posts with how many carry each, most-used first, then by name. */
export function tagCounts(posts: { tags: string[] }[]): TagCount[] {
  const counts = new Map<string, number>();
  for (const post of posts) {
    for (const tag of new Set(post.tags)) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([tag, count]) => ({ tag, count }))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "en"));
}

/**
 * Every topic that has a post, biggest first. A topic with posts but no record (an
 * author typed a new one in the editor) still appears, named by its key.
 */
export function buildTopicRail(posts: PostItem[], topics: Topic[]): TopicRailEntry[] {
  const records = new Map(topics.map((topic) => [topic.key, topic]));
  const keys = [...new Set(posts.map((post) => deriveTopic(post.metadata)).filter(Boolean))];
  return keys
    .map((key) => {
      const own = postsInTopic(posts, key);
      const tags = tagCounts(own);
      const record = records.get(key);
      return {
        key,
        label: record?.label ?? key,
        color: topicColor(key),
        description: record?.description ?? "",
        count: own.length,
        share: Math.round((own.length / posts.length) * 100),
        topTag: tags[0]?.tag ?? null,
        tags: tags.map((t) => t.tag),
        slugs: own.map((post) => post.slug),
      };
    })
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, "en"));
}

/** Rail entries whose name, description or tags contain the typed text. */
export function filterRail(rail: TopicRailEntry[], query: string): TopicRailEntry[] {
  const needle = query.trim().toLowerCase().replace(/^#/, "");
  if (!needle) return rail;
  return rail.filter(
    (entry) =>
      entry.label.toLowerCase().includes(needle) ||
      entry.description.toLowerCase().includes(needle) ||
      entry.tags.some((tag) => tag.includes(needle)),
  );
}

/** Posts carrying every selected tag; no selection keeps them all. */
export function postsWithEveryTag(posts: TopicPost[], selected: string[]): TopicPost[] {
  return posts.filter((post) => selected.every((tag) => post.tags.includes(tag)));
}

/** The `?tag=` values that name a tag this topic actually has, deduplicated, in URL order. */
export function selectedTags(requested: string[], available: TagCount[]): string[] {
  const known = new Set(available.map((t) => t.tag));
  return [...new Set(requested.map((tag) => tag.toLowerCase()))].filter((tag) => known.has(tag));
}

/** The query string for a tag selection (`tag=a&tag=b`), empty when nothing is selected. */
export function tagQuery(selected: string[]): string {
  const params = new URLSearchParams();
  for (const tag of selected) params.append("tag", tag);
  const query = params.toString();
  return query ? `?${query}` : "";
}

/** All that ordering and numbering need of a series: its posts in part order. */
type SeriesOrder = Pick<TopicSeries, "slugs">;

/**
 * Posts oldest first, except that the parts of one series keep their part order: a series
 * written newest-part-first would otherwise send a reader to its last part. The parts take
 * the slots their dates give them, so the rest of the order is untouched.
 */
function inReadingOrder<Post extends { slug: string; date: string | null }>(posts: Post[], series: SeriesOrder[]): Post[] {
  const ordered = [...posts].sort((a, b) => byNewest(b, a));
  for (const { slugs } of series) {
    const partOf = new Map(slugs.map((slug, index) => [slug, index]));
    const slots = ordered.flatMap((post, index) => (partOf.has(post.slug) ? [index] : []));
    const parts = slots.map((slot) => ordered[slot]).sort((a, b) => partOf.get(a.slug)! - partOf.get(b.slug)!);
    slots.forEach((slot, index) => (ordered[slot] = parts[index]));
  }
  return ordered;
}

/**
 * Where to begin a topic: the posts the owner picked (Settings → Topics), in their
 * order, skipping any that are no longer published here. With none picked, the
 * topic's earliest posts, in the order they were written (a series' parts in part order).
 */
export function startHere<Post extends { slug: string; date: string | null }>(
  posts: Post[],
  picked: string[],
  series: SeriesOrder[] = [],
): Post[] {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const chosen = picked.flatMap((slug) => bySlug.get(slug) ?? []);
  if (chosen.length > 0) return chosen.slice(0, START_HERE_LENGTH);
  return inReadingOrder(posts, series).slice(0, START_HERE_LENGTH);
}

/**
 * A series part's title as a list shows it: "Part 1 · From source to tokens" for the series' own
 * "Crafting a parser, part 1: from source to tokens", so a cut line still tells the parts apart. Titles that
 * don't follow that pattern, and posts outside a series, stay as written.
 */
export function listedTitle(title: string, slug: string, series: SeriesOrder[]): string {
  const part = series.map((entry) => entry.slugs.indexOf(slug)).find((index) => index >= 0);
  const name = partName(title);
  return part === undefined || name === title ? title : `Part ${part + 1} \u00b7 ${name}`;
}

/** A part's own name: "From source to tokens" of "Crafting a parser, part 1: from source to tokens". Other titles stay as written. */
export function partName(title: string): string {
  const named = title.match(/^.*?,?\s*part\s+\d+\s*[:\u2013\u2014-]\s*(.+)$/i);
  return named ? `${named[1][0].toUpperCase()}${named[1].slice(1)}` : title;
}

/** Series with at least one part in this topic. */
export function seriesInTopic(series: SeriesRecord[], key: string): TopicSeries[] {
  return series
    .filter((s) => s.parts.some((part) => part.topic === key))
    .map((s) => ({
      slug: s.slug,
      name: s.name,
      slugs: s.parts.map((part) => part.slug),
      parts: s.parts.map((part) => ({ slug: part.slug, number: part.part, name: partName(part.title), readingMin: part.reading_min, tags: part.tags })),
    }));
}

/**
 * The topic an old `/tags/{tag}` link lands on: the one with the most posts carrying
 * that tag (ties go to the bigger topic, the rail's order). `null` when no post has it.
 */
export function topicForTag(rail: TopicRailEntry[], posts: PostItem[], tag: string): string | null {
  let best: { key: string; hits: number } | null = null;
  for (const entry of rail) {
    const hits = postsWithEveryTag(postsInTopic(posts, entry.key), [tag]).length;
    if (hits > 0 && (!best || hits > best.hits)) best = { key: entry.key, hits };
  }
  return best?.key ?? null;
}

/** `29 Oct`: the table's and the strip's date. */
export function shortDate(date: string | null): string {
  if (!date) return "";
  return formatDay(date);
}

export type RelatedTopic = { key: string; label: string; color: string; shared: string[]; count: number };

/**
 * Topics whose posts share tags with this one, closest first. Distance is the number of
 * distinct shared tags; ties go to the bigger topic. A topic's own key never counts as
 * a shared tag (every Rust post carries it).
 */
export function relatedTopics(rail: TopicRailEntry[], key: string, limit = 5): RelatedTopic[] {
  const own = rail.find((entry) => entry.key === key);
  if (!own) return [];
  const ownTags = new Set(own.tags);
  return rail
    .filter((entry) => entry.key !== key)
    .map((entry) => ({
      key: entry.key,
      label: entry.label,
      color: entry.color,
      count: entry.count,
      shared: entry.tags.filter((tag) => ownTags.has(tag) && tag !== key && tag !== entry.key),
    }))
    .filter((entry) => entry.shared.length > 0)
    .sort((a, b) => b.shared.length - a.shared.length || b.count - a.count || a.label.localeCompare(b.label, "en"))
    .slice(0, limit);
}

export type TopicFacts = {
  /** Reading time of every post, in minutes. */
  totalMinutes: number;
  /** `YYYY-MM-DD` of the first post, or null with none. */
  since: string | null;
  /** Posts per year, oldest year first. */
  perYear: { year: string; count: number }[];
};

export function topicFacts(posts: TopicPost[]): TopicFacts {
  const years = new Map<string, number>();
  for (const post of posts) {
    const year = post.date?.slice(0, 4);
    if (year) years.set(year, (years.get(year) ?? 0) + 1);
  }
  const dates = posts.flatMap((post) => (post.date ? [post.date] : [])).sort();
  return {
    totalMinutes: posts.reduce((sum, post) => sum + post.readingMin, 0),
    since: dates[0] ?? null,
    perYear: [...years.entries()].sort((a, b) => a[0].localeCompare(b[0], "en")).map(([year, count]) => ({ year, count })),
  };
}

/** "3 h 20 min" / "45 min": a topic's total reading time. */
export function formatMinutes(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `${Math.floor(minutes / 60)} h` : `${Math.floor(minutes / 60)} h ${rest} min`;
}

/** The posts in `posts` the site's most-read list names, in its rank order. */
export function popularIn<Post extends { slug: string }>(posts: Post[], rankedSlugs: string[]): Post[] {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  return rankedSlugs.flatMap((slug) => bySlug.get(slug) ?? []);
}

/** The line of context under each number of the Topic page's stat strip (board 42, M448). */
export type StripContext = { inSeries: number; seriesStarted: number; averageMinutes: number };

/**
 * `readSlugs` and `startedSlugs` are the visitor's: a series is "in progress" once one of its parts is read or
 * started and not every part is read.
 */
export function stripContext(posts: TopicPost[], series: SeriesOrder[], readSlugs: Set<string>, startedSlugs: Set<string>): StripContext {
  const seriesSlugs = new Set(series.flatMap((entry) => entry.slugs));
  const seriesStarted = series.filter((entry) => {
    const touched = entry.slugs.some((slug) => readSlugs.has(slug) || startedSlugs.has(slug));
    return touched && !entry.slugs.every((slug) => readSlugs.has(slug));
  }).length;
  const minutes = posts.reduce((sum, post) => sum + post.readingMin, 0);
  return {
    inSeries: posts.filter((post) => seriesSlugs.has(post.slug)).length,
    seriesStarted,
    averageMinutes: posts.length ? Math.round(minutes / posts.length) : 0,
  };
}

/** "today", "3 days ago", "7 weeks ago", "5 months ago": how long since `date` (`YYYY-MM-DD`). */
export function agoLabel(date: string, today: Date): string {
  const days = Math.max(0, Math.floor((today.getTime() - new Date(`${date}T00:00:00Z`).getTime()) / DAY_MS));
  if (days === 0) return "today";
  if (days < 14) return days === 1 ? "yesterday" : `${days} days ago`;
  if (days < 70) return `${Math.floor(days / 7)} weeks ago`;
  return `${Math.floor(days / 30)} months ago`;
}

export const TOPIC_SORTS = ["posts", "newest", "az"] as const;
export type TopicSort = (typeof TOPIC_SORTS)[number];

export function parseTopicSort(value: string | string[] | undefined): TopicSort {
  const raw = Array.isArray(value) ? value[0] : value;
  return TOPIC_SORTS.find((sort) => sort === raw) ?? "posts";
}

/** What a topic's row on Home and on the Topics page says about it (board 51). */
export type TopicCard = {
  key: string;
  label: string;
  color: string;
  description: string;
  count: number;
  seriesCount: number;
  totalMinutes: number;
  /** The three most-used tags, the topic's own key left out. */
  tags: string[];
  /** Every tag the topic's posts carry with how many do, most-used first: what the Topics page's search looks through. */
  tagCounts: TagCount[];
  /** The newest posts, newest first, at most `CARD_POSTS`. */
  recent: TopicCardPost[];
  slugs: string[];
};

/** How many of a topic's newest posts a card carries: the newest, then the three an open row lists beside it. */
export const CARD_POSTS = 4;

export type TopicCardPost = Pick<TopicPost, "slug" | "title" | "summary" | "date" | "readingMin">;

/** The cards for every topic in `rail`, in the order `sort` asks for (ties keep the rail's biggest-first order). */
export function topicCards(posts: PostItem[], series: SeriesRecord[], rail: TopicRailEntry[], sort: TopicSort): TopicCard[] {
  const cards = rail.map((entry): TopicCard => {
    const own = postsInTopic(posts, entry.key);
    return {
      key: entry.key,
      label: entry.label,
      color: entry.color,
      description: entry.description,
      count: entry.count,
      seriesCount: seriesInTopic(series, entry.key).length,
      totalMinutes: topicFacts(own).totalMinutes,
      tags: tagCounts(own).slice(0, 3).map((item) => item.tag),
      tagCounts: tagCounts(own),
      recent: own.slice(0, CARD_POSTS).map(({ slug, title, summary, date, readingMin }) => ({ slug, title, summary, date, readingMin })),
      slugs: entry.slugs,
    };
  });
  if (sort === "newest") return cards.sort((a, b) => (b.recent[0]?.date ?? "").localeCompare(a.recent[0]?.date ?? "", "en"));
  if (sort === "az") return cards.sort((a, b) => a.label.localeCompare(b.label, "en"));
  return cards;
}

/** Weeks of posting history a topic's band is textured with, the current week last (board 51). */
export const PULSE_WEEKS = 52;

const WEEK_MS = 7 * DAY_MS;

/** Posts per week for the `weeks` weeks ending today, oldest week first; anything older or in the future is left out. */
export function weeklyPosts(dates: (string | null)[], today: Date, weeks = PULSE_WEEKS): number[] {
  const counts = new Array<number>(weeks).fill(0);
  const endOfToday = Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1);
  for (const date of dates) {
    if (!date) continue;
    const age = Math.floor((endOfToday - 1 - Date.parse(`${date.slice(0, 10)}T00:00:00Z`)) / WEEK_MS);
    if (age >= 0 && age < weeks) counts[weeks - 1 - age] += 1;
  }
  return counts;
}

/** A topic as the stack draws it: its card, its place in the chosen sort (from 1) and its posting history. */
export type RankedTopic = TopicCard & { rank: number; weeks: number[] };

/** Numbers `cards` in the order given; a search later narrows the list without renumbering it. */
export function rankTopics(cards: TopicCard[], posts: PostItem[], today: Date): RankedTopic[] {
  const dateOf = new Map(posts.map((post) => [post.slug, post.date]));
  return cards.map((card, index) => ({ ...card, rank: index + 1, weeks: weeklyPosts(card.slugs.map((slug) => dateOf.get(slug) ?? null), today) }));
}

/** With more topics than this the Topics page keeps only the first few as bands of the stack and lists the rest as rows (board 51). */
export const MAX_BANDS = 8;
/** How many stay bands once the rest become rows. */
export const LEADING_BANDS = 5;

/** The stack's bands and the index rows of the Topics page, in the order they were given. */
export function splitForIndex<Card>(cards: Card[]): { bands: Card[]; rows: Card[] } {
  if (cards.length <= MAX_BANDS) return { bands: cards, rows: [] };
  return { bands: cards.slice(0, LEADING_BANDS), rows: cards.slice(LEADING_BANDS) };
}

export type TopicSearchHit = { tag: string; topicKey: string; topicLabel: string; color: string; count: number };

const normalized = (text: string) => text.trim().toLowerCase();

/** Every tag once, most-used first: a tag used under several topics is listed under the one with the most of its posts. */
export function allTags(cards: TopicCard[]): TopicSearchHit[] {
  const hits = cards
    .flatMap((card) => card.tagCounts.map(({ tag, count }) => ({ tag, topicKey: card.key, topicLabel: card.label, color: card.color, count })))
    .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag, "en"));
  const seen = new Set<string>();
  return hits.filter((hit) => !seen.has(hit.tag) && seen.add(hit.tag));
}

/** What a search on the Topics page finds: topics whose name or description holds the text, and tags that do. */
export function searchTopics<Card extends TopicCard>(cards: Card[], query: string): { topics: Card[]; tags: TopicSearchHit[] } {
  const needle = normalized(query).replace(/^#/, "");
  if (needle === "") return { topics: cards, tags: [] };
  const topics = cards.filter((card) => normalized(card.label).includes(needle) || normalized(card.description).includes(needle));
  return { topics, tags: allTags(cards).filter((hit) => normalized(hit.tag).includes(needle)) };
}

/** Where the Topics page's Find button goes: the result named exactly `query`, else the first. A leading `#` asks for a tag. */
export function bestTopicHref(cards: TopicCard[], query: string): string | null {
  const needle = normalized(query).replace(/^#/, "");
  if (needle === "") return null;
  const found = searchTopics(cards, query);
  const topics = found.topics.map((card) => ({ name: card.label, href: `/topics/${card.key}` }));
  const tags = found.tags.map((hit) => ({ name: hit.tag, href: `/topics?tag=${encodeURIComponent(hit.tag)}` }));
  const hits = query.trim().startsWith("#") ? [...tags, ...topics] : [...topics, ...tags];
  return (hits.find((hit) => normalized(hit.name) === needle) ?? hits[0])?.href ?? null;
}
