import type { PostItem } from "./api";
import { postPath } from "./cmsPages";
import { DAY_MS, formatDay } from "./dates";
import { READ_PERCENT, type ReadHistory } from "./readHistory";
import type { SeriesRecord } from "./series";
import { deriveTopic } from "./topic";
import { plural } from "./plural";

export type InsightKind = "resume" | "series" | "fresh" | "topic" | "short" | "start" | "again" | "newest" | "first" | "long" | "graph" | "topics";

/** One thing worth the reader's next click: what it is, the numbers behind it, and where it leads. */
export type ArticleInsight = {
  key: string;
  kind: InsightKind;
  headline: string;
  /** The facts the headline rests on, in a line. */
  evidence: string;
  action: { label: string; href: string };
  /** The topic the insight is about, for its colour. */
  topic: string | null;
  /** Only good to know: it takes a place that nothing about this reader's own reading needs. */
  calm?: boolean;
};

/** The word above each kind of insight. */
export const INSIGHT_KINDS: Record<InsightKind, string> = {
  resume: "Unfinished",
  series: "Series",
  fresh: "New",
  topic: "Topic",
  short: "A quick one",
  start: "Where to start",
  again: "Read again",
  newest: "Newest",
  first: "First post",
  long: "A long read",
  graph: "Graph",
  topics: "Topics",
};

/** What always shows; a fourth card would push the list under the fold. */
const SHOWN = 3;
/** A post this short is worth suggesting for "a minute to spare". */
const SHORT_MIN = 4;

const percentOf = (history: ReadHistory, slug: string) => history[slug]?.percent ?? 0;
const isRead = (history: ReadHistory, slug: string) => percentOf(history, slug) >= READ_PERCENT;

/**
 * Insights over this reader's own history: unfinished posts, the next part of a series they started, posts newer
 * than their last visit, a topic they are part way through and a short unread post. Worked out from what is in
 * the browser; nothing is sent anywhere and no model is involved. Best first, always three: `goodToKnow` takes the places
 * that are left. `today` is null until the page runs in the browser, whose day it is.
 */
export function articleInsights(
  posts: PostItem[],
  series: SeriesRecord[],
  history: ReadHistory,
  { labelOf = (topic) => topic, today = null }: { labelOf?: (topic: string) => string; today?: Date | null } = {},
): ArticleInsight[] {
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const newestFirst = [...posts].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "", "en"));
  const found: ArticleInsight[] = [];

  const unfinished = Object.entries(history)
    .filter(([slug, entry]) => bySlug.has(slug) && entry.percent > 0 && entry.percent < READ_PERCENT)
    .sort((a, b) => b[1].updatedAt - a[1].updatedAt)[0];
  if (unfinished) {
    const post = bySlug.get(unfinished[0])!;
    const percent = Math.round(unfinished[1].percent);
    found.push({
      key: `resume:${post.slug}`,
      kind: "resume",
      headline: `Finish “${post.title}”`,
      evidence: `${percent}% read · ${Math.max(1, Math.ceil(post.reading_min * (1 - percent / 100)))} min left`,
      action: { label: "Resume", href: postPath(post.slug) },
      topic: deriveTopic(post.metadata) || null,
    });
  }

  for (const record of series) {
    const parts = record.parts.filter((part) => bySlug.has(part.slug));
    const done = parts.filter((part) => isRead(history, part.slug));
    const next = parts.find((part) => !isRead(history, part.slug));
    if (done.length === 0 || !next) continue;
    if (next.slug === unfinished?.[0]) continue;
    found.push({
      key: `series:${record.slug}`,
      kind: "series",
      headline: `Part ${next.part} of ${record.name} is next`,
      evidence: `${done.length} of ${parts.length} parts read`,
      action: { label: "Start part " + next.part, href: postPath(next.slug) },
      topic: deriveTopic(bySlug.get(next.slug)!.metadata) || null,
    });
    break;
  }

  const lastVisit = Math.max(0, ...Object.values(history).map((entry) => entry.updatedAt));
  if (lastVisit > 0) {
    const fresh = newestFirst.filter((post) => !history[post.slug] && post.date && Date.parse(`${post.date}T00:00:00Z`) > lastVisit - DAY_MS);
    if (fresh.length > 0) {
      found.push({
        key: "fresh",
        kind: "fresh",
        headline: `${plural(fresh.length, "new post")} since you last read`,
        evidence: `Newest: “${fresh[0].title}”`,
        action: { label: "Open newest", href: postPath(fresh[0].slug) },
        topic: deriveTopic(fresh[0].metadata) || null,
      });
    }
  }

  const byTopic = postsByTopic(posts);
  const partWay = [...byTopic.entries()]
    .map(([key, list]) => ({ key, left: list.filter((p) => !isRead(history, p.slug)).length, read: list.filter((p) => isRead(history, p.slug)).length, total: list.length }))
    .filter((topic) => topic.read > 0 && topic.left > 0)
    .sort((a, b) => b.read - a.read || a.left - b.left || a.key.localeCompare(b.key, "en"))[0];
  if (partWay) {
    found.push({
      key: `topic:${partWay.key}`,
      kind: "topic",
      headline: `${plural(partWay.left, "post")} left in ${labelOf(partWay.key)}`,
      evidence: `${partWay.read} of ${partWay.total} read`,
      action: { label: "Show unread", href: `/writing?topic=${encodeURIComponent(partWay.key)}&state=unread` },
      topic: partWay.key,
    });
  }

  const short = [...posts]
    .filter((post) => !history[post.slug] && post.reading_min <= SHORT_MIN)
    .sort((a, b) => a.reading_min - b.reading_min || (b.date ?? "").localeCompare(a.date ?? "", "en"))[0];
  if (short) {
    found.push({
      key: `short:${short.slug}`,
      kind: "short",
      headline: `“${short.title}” takes ${short.reading_min} min`,
      evidence: `The shortest post you have not opened`,
      action: { label: "Read it", href: postPath(short.slug) },
      topic: deriveTopic(short.metadata) || null,
    });
  }

  // Nothing read yet: the one useful thing to say is where to begin.
  if (Object.keys(history).length === 0 && newestFirst[0]) {
    const minutes = posts.reduce((sum, post) => sum + post.reading_min, 0);
    found.unshift({
      key: "start",
      kind: "start",
      headline: `${plural(posts.length, "post")}, about ${Math.max(1, Math.round(minutes / 60))} h of reading`,
      evidence: `Newest: “${newestFirst[0].title}”`,
      action: { label: "Start with the newest", href: postPath(newestFirst[0].slug) },
      topic: deriveTopic(newestFirst[0].metadata) || null,
    });
  }

  return withoutRepeats([...found, ...goodToKnow(posts, series, history, labelOf, today)]).slice(0, SHOWN);
}

function postsByTopic(posts: PostItem[]): Map<string, PostItem[]> {
  const byTopic = new Map<string, PostItem[]>();
  for (const post of posts) {
    const key = deriveTopic(post.metadata);
    if (key) byTopic.set(key, [...(byTopic.get(key) ?? []), post]);
  }
  return byTopic;
}

/** Two cards never lead to the same page: the better one stays. */
function withoutRepeats(insights: ArticleInsight[]): ArticleInsight[] {
  const led = new Set<string>();
  return insights.filter(({ action }) => !led.has(action.href) && led.add(action.href));
}

/** A finished post is worth offering again once it has been a while. */
const AGAIN_AFTER_DAYS = 14;

const minutesOf = (posts: PostItem[]) => posts.reduce((sum, post) => sum + post.reading_min, 0);

/** The same list, begun at another place every day. */
function turned<T>(list: T[], today: Date | null): T[] {
  if (today === null || list.length === 0) return list;
  const start = Math.floor(today.getTime() / DAY_MS) % list.length;
  return [...list.slice(start), ...list.slice(0, start)];
}

/**
 * True things about the posts that hold for any reader, for the places the insights leave: what is unread first, then what
 * they have read, then the two pages that are always there. Which of them comes first changes with the day. None repeats
 * the page's own lists (recently revised, most read, follow).
 */
function goodToKnow(posts: PostItem[], series: SeriesRecord[], history: ReadHistory, labelOf: (topic: string) => string, today: Date | null): ArticleInsight[] {
  const dated = posts.filter((post) => post.date).sort((a, b) => a.date!.localeCompare(b.date!, "en"));
  const about = (kind: InsightKind, post: PostItem, headline: string, evidence: string, label = "Read it"): ArticleInsight => ({
    key: `${kind}:${post.slug}`,
    kind,
    headline,
    evidence,
    action: { label, href: postPath(post.slug) },
    topic: deriveTopic(post.metadata) || null,
    calm: true,
  });
  const out = (post: PostItem) => `${formatDay(post.date!)} · ${post.reading_min} min`;

  const newest = dated.at(-1);
  const first = dated.length > 1 ? dated[0] : undefined;
  const long = posts.length > 1 ? [...posts].sort((a, b) => b.reading_min - a.reading_min)[0] : undefined;
  const single = [
    { post: newest, card: newest && about("newest", newest, `“${newest.title}” is the newest post`, out(newest)) },
    { post: long, card: long && about("long", long, `“${long.title}” is the longest post here`, `${long.reading_min} min of reading`) },
    { post: first, card: first && about("first", first, `It began with “${first.title}”`, out(first)) },
  ];
  const cards = (read: boolean) => single.flatMap(({ post, card }) => (post && card && isRead(history, post.slug) === read ? [card] : []));

  const untouched = (list: { slug: string }[]) => list.every(({ slug }) => percentOf(history, slug) === 0);
  const bySlug = new Map(posts.map((post) => [post.slug, post]));
  const newSeries = series
    .map((record) => ({ record, parts: record.parts.flatMap((part) => bySlug.get(part.slug) ?? []) }))
    .filter(({ parts }) => parts.length > 1 && untouched(parts))
    .map(
      ({ record, parts }): ArticleInsight => ({
        ...about("series", parts[0], `${record.name}, from the start`, `${plural(parts.length, "part")} · ${minutesOf(parts)} min in all`, "Start the series"),
        key: `series:${record.slug}`,
      }),
    );
  const newTopics = [...postsByTopic(posts)]
    .filter(([, list]) => list.length > 1 && untouched(list))
    .map(
      ([key, list]): ArticleInsight => ({
        key: `topic:${key}`,
        kind: "topic",
        headline: `${plural(list.length, "post")} on ${labelOf(key)}`,
        evidence: `None opened yet · ${minutesOf(list)} min in all`,
        action: { label: "Show them", href: `/writing?topic=${encodeURIComponent(key)}` },
        topic: key,
        calm: true,
      }),
    );

  const longAgo = today
    ? Object.entries(history)
        .filter(([slug, entry]) => bySlug.has(slug) && isRead(history, slug) && today.getTime() - entry.updatedAt >= AGAIN_AFTER_DAYS * DAY_MS)
        .sort((a, b) => a[1].updatedAt - b[1].updatedAt)
        .map(([slug, entry]) => about("again", bySlug.get(slug)!, `Read “${bySlug.get(slug)!.title}” again`, `You last read it ${formatDay(entry.updatedAt)}`, "Read again"))
    : [];

  const always: ArticleInsight[] = [
    { key: "graph", kind: "graph", headline: "See how the posts connect", evidence: "Every post and the links between them", action: { label: "Open the graph", href: "/graph" }, topic: null, calm: true },
    { key: "topics", kind: "topics", headline: "Find a post by its topic", evidence: "Every topic with its posts", action: { label: "See the topics", href: "/topics" }, topic: null, calm: true },
  ];
  const unread = [...cards(false), ...turned(newSeries, today).slice(0, 1), ...turned(newTopics, today).slice(0, 1)];
  return [...turned(unread, today), ...turned(longAgo, today).slice(0, 1), ...turned(cards(true), today), ...always];
}
