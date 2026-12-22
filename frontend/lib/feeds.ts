/**
 * The feeds a reader can subscribe to (ReaderPlus board, "Feeds for exactly what you
 * read"): everything, each topic that has posts, each series that has parts. While the owner has topic feeds off, only the site-wide ones. The backend
 * answers 404 for an empty topic or series, so only ones with something published are listed.
 */

import type { PostItem } from "./api";
import type { ChangelogItem } from "./changelog";
import type { SeriesRecord } from "./series";
import { deriveTopic, topicInk, type Topic } from "./topic";

/** How many of a feed's newest entries the page can show. */
const LATEST = 3;

export type FeedEntry = { title: string; href: string; date: string | null };

export type FeedRow = { label: string; path: string; latest: FeedEntry[] } & (
  | { kind: "all" | "til" | "changelog" | "series" }
  | { kind: "topic"; colour: string }
);

const postEntry = (post: Pick<PostItem, "slug" | "title" | "date">): FeedEntry => ({ title: post.title, href: `/writing/${post.slug}`, date: post.date });

/** `posts`, `tils` and `changes` newest first; the last two only fill in what the page previews. */
export function feedRows(
  topics: Topic[],
  posts: PostItem[],
  series: SeriesRecord[],
  topicFeeds = true,
  { tils = [], changes = [] }: { tils?: PostItem[]; changes?: ChangelogItem[] } = {},
): FeedRow[] {
  const byTopic = (key: string) => posts.filter((post) => deriveTopic(post.metadata) === key);
  return [
    { kind: "all", label: "Everything", path: "/feed.xml", latest: posts.slice(0, LATEST).map(postEntry) },
    {
      kind: "til",
      label: "TIL",
      path: "/til.xml",
      latest: tils.slice(0, LATEST).map((note) => ({ title: note.title, href: `/til/${note.slug}`, date: note.date })),
    },
    {
      kind: "changelog",
      label: "Changelog",
      path: "/changelog.xml",
      latest: changes.slice(0, LATEST).map((change) => ({ title: change.title, href: `${change.path}#changes`, date: change.date })),
    },
    ...(topicFeeds ? topics : []).flatMap((topic): FeedRow[] => {
      const mine = byTopic(topic.key);
      if (mine.length === 0) return [];
      return [{ kind: "topic", label: topic.label, path: `/topics/${topic.key}.xml`, colour: topicInk(topic), latest: mine.slice(0, LATEST).map(postEntry) }];
    }),
    ...(topicFeeds ? series : [])
      .filter((s) => s.parts.length > 0)
      .map(
        (s): FeedRow => ({
          kind: "series",
          label: s.name,
          path: `/series/${s.slug}.xml`,
          latest: s.parts.slice(-LATEST).reverse().map(postEntry),
        }),
      ),
  ];
}

const XML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&apos;" };
const escapeXml = (text: string) => text.replace(/[&<>"']/g, (character) => XML_ESCAPES[character]);

/** An OPML 2.0 list of the feeds, the file a reader app imports them all from. */
export function opml(rows: Pick<FeedRow, "kind" | "label" | "path">[], origin: string): string {
  const outlines = rows.map((row) => {
    const name = escapeXml(row.kind === "series" ? `${row.label} (series)` : row.label);
    return `    <outline type="rss" text="${name}" title="${name}" xmlUrl="${escapeXml(new URL(row.path, origin).href)}" />`;
  });
  return ['<?xml version="1.0" encoding="UTF-8"?>', '<opml version="2.0">', "  <head>", "    <title>Feeds</title>", "  </head>", "  <body>", ...outlines, "  </body>", "</opml>", ""].join("\n");
}
