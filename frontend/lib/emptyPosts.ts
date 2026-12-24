import { showsEverything } from "./phoneArticles";
import { DEFAULT_QUERY, LONG_FROM_MIN, SHORT_UNDER_MIN, type ReadState, type WritingQuery } from "./writing";

type Empty = { title: string; text: string; query: string };

/** What an empty list of the reader's own says, by what they asked for. */
const OWN_LISTS: Partial<Record<ReadState, Empty>> = {
  saved: { title: "Nothing saved yet", text: "Press the bookmark on a post and it waits for you here.", query: "saved" },
  started: { title: "Nothing half read", text: "A post you leave before its end waits for you here.", query: "reads WHERE NOT finished" },
  read: { title: "Nothing finished yet", text: "A post you read to its end is kept here.", query: "reads WHERE finished" },
  unread: { title: "You have read everything", text: "The next post shows up here as soon as it is out.", query: "posts WHERE NOT read" },
};

const STATE_IN_SQL: Record<ReadState, string | null> = { all: null, unread: "NOT read", started: "started", read: "read", saved: "saved" };
const quoted = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** What the list of articles says when it has none: of `total` posts, `query` left nothing. */
export function emptyPosts(total: number, query: WritingQuery): Empty {
  if (total === 0) return { title: "Nothing published yet", text: "Posts show up here as soon as the first one is published.", query: "posts" };
  const own = OWN_LISTS[query.state];
  if (own && showsEverything({ ...query, state: DEFAULT_QUERY.state, sort: DEFAULT_QUERY.sort })) return own;
  const asked = [
    query.topic && `topic = ${quoted(query.topic)}`,
    query.tag && `tag = ${quoted(query.tag)}`,
    query.q && `title ILIKE ${quoted(`%${query.q}%`)}`,
    STATE_IN_SQL[query.state],
    query.length === "short" && `minutes < ${SHORT_UNDER_MIN}`,
    query.length === "long" && `minutes >= ${LONG_FROM_MIN}`,
    query.kind !== "all" && `series IS ${query.kind === "series" ? "NOT " : ""}NULL`,
    query.week && `week = ${quoted(query.week)}`,
  ].filter(Boolean);
  return { title: "No posts match these filters", text: "Try a different topic or clear the filters.", query: `posts WHERE ${asked.join(" AND ")}` };
}
