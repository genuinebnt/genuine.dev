/**
 * The feeds a reader can subscribe to (ReaderPlus board, "Feeds for exactly what you
 * read"): everything, each topic that has posts, each series that has parts. While the owner has topic feeds off, only the site-wide ones. The backend
 * answers 404 for an empty topic or series, so only ones with something published are listed.
 */

import type { PostItem } from "./api";
import type { SeriesRecord } from "./series";
import { deriveTopic, topicInk, type Topic } from "./topic";

export type FeedRow =
  | { kind: "all"; label: string; path: string }
  | { kind: "til"; label: string; path: string }
  | { kind: "changelog"; label: string; path: string }
  | { kind: "topic"; label: string; path: string; colour: string }
  | { kind: "series"; label: string; path: string };

export function feedRows(topics: Topic[], posts: PostItem[], series: SeriesRecord[], topicFeeds = true): FeedRow[] {
  const withPosts = new Set(posts.map((post) => deriveTopic(post.metadata)));
  return [
    { kind: "all", label: "Everything", path: "/feed.xml" },
    { kind: "til", label: "TIL", path: "/til.xml" },
    { kind: "changelog", label: "Changelog", path: "/changelog.xml" },
    ...(topicFeeds ? topics : [])
      .filter((topic) => withPosts.has(topic.key))
      .map((topic): FeedRow => ({ kind: "topic", label: topic.label, path: `/topics/${topic.key}.xml`, colour: topicInk(topic) })),
    ...(topicFeeds ? series : [])
      .filter((s) => s.parts.length > 0)
      .map((s): FeedRow => ({ kind: "series", label: `${s.name} (series)`, path: `/series/${s.slug}.xml` })),
  ];
}
