import type { PostItem } from "./api";
import { postPath } from "./cmsPages";
import { DAY_MS } from "./dates";
import { READ_PERCENT, type ReadHistory } from "./readHistory";
import type { SeriesRecord } from "./series";
import { deriveTopic } from "./topic";
import { plural } from "./plural";

export type InsightKind = "resume" | "series" | "fresh" | "topic" | "short" | "start";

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
};

/** The word above each kind of insight. */
export const INSIGHT_KINDS: Record<InsightKind, string> = {
  resume: "Unfinished",
  series: "Series",
  fresh: "New",
  topic: "Topic",
  short: "A quick one",
  start: "Where to start",
};

/** What shows at most; a fourth card would push the list under the fold. */
const SHOWN = 3;
/** A post this short is worth suggesting for "a minute to spare". */
const SHORT_MIN = 4;

const percentOf = (history: ReadHistory, slug: string) => history[slug]?.percent ?? 0;
const isRead = (history: ReadHistory, slug: string) => percentOf(history, slug) >= READ_PERCENT;

/**
 * Insights over this reader's own history: unfinished posts, the next part of a series they started, posts newer
 * than their last visit, a topic they are part way through and a short unread post. Worked out from what is in
 * the browser; nothing is sent anywhere and no model is involved. Best first, at most three.
 */
export function articleInsights(posts: PostItem[], series: SeriesRecord[], history: ReadHistory, labelOf: (topic: string) => string = (topic) => topic): ArticleInsight[] {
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

  const byTopic = new Map<string, PostItem[]>();
  for (const post of posts) {
    const key = deriveTopic(post.metadata);
    if (key) byTopic.set(key, [...(byTopic.get(key) ?? []), post]);
  }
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

  return found.slice(0, SHOWN);
}
