import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import type { SeriesPart, SeriesRecord } from "./series";
import type { Topic } from "./topic";
import {
  agoLabel,
  stripContext,
  buildTopicRail,
  filterRail,
  listedTitle,
  seriesInTopic,
  postsInTopic,
  popularIn,
  postsWithEveryTag,
  relatedTopics,
  selectedTags,
  startHere,
  tagCounts,
  tagQuery,
  topicCards,
  parseTopicSort,
  topicForTag,
  allTags,
  splitForIndex,
  rankTopics,
  weeklyPosts,
  bestTopicHref,
  searchTopics,
} from "./topicPage";

function post(slug: string, date: string, topic: string, tags: string[]): PostItem {
  return { slug, title: slug, summary: null, reading_min: 5, date, updated: date, metadata: { topic, tags } };
}

const posts = [
  post("queue", "2026-10-29", "rust", ["atomics", "lock-free", "unsafe"]),
  post("tokio", "2026-10-14", "rust", ["async", "tokio"]),
  post("pin", "2026-09-09", "rust", ["async", "unsafe"]),
  post("ownership", "2025-12-03", "rust", ["ownership"]),
  post("raft", "2026-08-01", "distributed", ["raft", "async"]),
  post("ssrf", "2026-07-01", "infosec", ["ssrf"]),
];

const topics: Topic[] = [
  { key: "rust", label: "Rust", tone: "acc", color: null, description: "Atomics, async, unsafe.", cover: "rust", start_here: [] },
  { key: "distributed", label: "Distributed systems", tone: "vio", color: null, description: "Consensus.", cover: "dist", start_here: [] },
];

describe("buildTopicRail", () => {
  it("orders topics by post count and names each from its record", () => {
    const rail = buildTopicRail(posts, topics);
    expect(rail.map((t) => t.key)).toEqual(["rust", "distributed", "infosec"]);
    expect(rail[0]).toMatchObject({ label: "Rust", count: 4, share: 67, topTag: "async" });
  });

  it("keeps a topic that has posts but no record, named by its key", () => {
    const infosec = buildTopicRail(posts, topics).find((t) => t.key === "infosec");
    expect(infosec).toMatchObject({ label: "infosec", description: "", count: 1 });
  });
});

describe("filterRail", () => {
  it("matches a topic by one of its tags, with or without the hash", () => {
    const rail = buildTopicRail(posts, topics);
    expect(filterRail(rail, "#tokio").map((t) => t.key)).toEqual(["rust"]);
    expect(filterRail(rail, "consensus").map((t) => t.key)).toEqual(["distributed"]);
    expect(filterRail(rail, "  ")).toHaveLength(3);
  });
});

describe("tag filters", () => {
  const rust = postsInTopic(posts, "rust");

  it("drops the topic's own key from its posts' tags", () => {
    const tagged = postsInTopic([post("intro", "2026-01-01", "rust", ["rust", "ownership"])], "rust");
    expect(tagged[0].tags).toEqual(["ownership"]);
  });

  it("lists a topic's posts newest first", () => {
    expect(rust.map((p) => p.slug)).toEqual(["queue", "tokio", "pin", "ownership"]);
  });

  it("keeps only posts carrying every selected tag", () => {
    expect(postsWithEveryTag(rust, ["async", "unsafe"]).map((p) => p.slug)).toEqual(["pin"]);
    expect(postsWithEveryTag(rust, [])).toHaveLength(4);
  });

  it("drops requested tags this topic doesn't have and repeats", () => {
    expect(selectedTags(["Unsafe", "raft", "unsafe", "async"], tagCounts(rust))).toEqual(["unsafe", "async"]);
  });

  it("writes the selection as repeated tag parameters", () => {
    expect(tagQuery(["lock-free", "unsafe"])).toBe("?tag=lock-free&tag=unsafe");
    expect(tagQuery([])).toBe("");
  });
});

describe("startHere", () => {
  const rust = postsInTopic(posts, "rust");

  it("follows the owner's picks in their order, skipping ones no longer in the topic", () => {
    expect(startHere(rust, ["queue", "gone", "ownership"]).map((p) => p.slug)).toEqual(["queue", "ownership"]);
  });

  it("begins with the topic's earliest posts when nothing is picked", () => {
    expect(startHere(rust, []).map((p) => p.slug)).toEqual(["ownership", "pin", "tokio"]);
    expect(startHere(rust, ["gone"]).map((p) => p.slug)).toEqual(["ownership", "pin", "tokio"]);
  });

  it("begins a series at its first part even when its parts were dated newest-first", () => {
    const parser = [
      post("parser-1", "2026-12-10", "rust", []),
      post("parser-2", "2026-12-02", "rust", []),
      post("parser-3", "2026-11-20", "rust", []),
      post("ownership", "2026-12-15", "rust", []),
    ];
    const series = [{ slug: "parser", name: "Parser", slugs: ["parser-1", "parser-2", "parser-3"] }];
    expect(startHere(postsInTopic(parser, "rust"), [], series).map((p) => p.slug)).toEqual([
      "parser-1",
      "parser-2",
      "parser-3",
    ]);
  });
});

describe("topicForTag", () => {
  it("sends an old tag link to the topic with the most posts carrying it", () => {
    const rail = buildTopicRail(posts, topics);
    expect(topicForTag(rail, posts, "async")).toBe("rust");
    expect(topicForTag(rail, posts, "raft")).toBe("distributed");
    expect(topicForTag(rail, posts, "nope")).toBeNull();
  });
});

describe("relatedTopics", () => {
  const rail = buildTopicRail(posts, []);
  it("ranks topics by shared tags and ignores the topics' own keys", () => {
    const related = relatedTopics(rail, "rust");
    expect(related.map((r) => [r.key, r.shared])).toEqual([["distributed", ["async"]]]);
  });
  it("is empty for an unknown topic", () => {
    expect(relatedTopics(rail, "nope")).toEqual([]);
  });
});

describe("popularIn", () => {
  it("keeps the site's rank order and drops posts from other topics", () => {
    const own = postsInTopic(posts, "rust");
    expect(popularIn(own, ["raft", "pin", "queue"]).map((p) => p.slug)).toEqual(["pin", "queue"]);
  });
});

describe("listedTitle", () => {
  const series = [{ slug: "parser", name: "Parser", slugs: ["p1", "p2"] }];

  it("shortens a series part to its number and its own title", () => {
    expect(listedTitle("Crafting a parser, part 2: grammars and recursive descent", "p2", series)).toBe(
      "Part 2 \u00b7 Grammars and recursive descent",
    );
  });

  it("leaves a title that doesn't carry a part marker, and a post outside any series, as written", () => {
    expect(listedTitle("Writing a lock-free queue from scratch", "p1", series)).toBe("Writing a lock-free queue from scratch");
    expect(listedTitle("Crafting a parser, part 2: x", "elsewhere", series)).toBe("Crafting a parser, part 2: x");
  });
});

describe("seriesInTopic", () => {
  const part = (number: number, topic: string, title: string): SeriesPart => ({
    slug: `p${number}`, title, summary: null, part: number, label: null, reading_min: 3, status: "published", date: null, topic, tags: ["parsing"],
  });
  const record = (parts: SeriesPart[]): SeriesRecord => ({ slug: "parser", name: "Parser", description: "", status: "in_progress", planned_parts: [], outcomes: [], completion: "", parts });

  it("keeps every part of a series that touches the topic, each under its own name", () => {
    const [series] = seriesInTopic([record([part(1, "rust", "Crafting a parser, part 1: from source to tokens"), part(2, "distributed", "Sharding the parse")])], "rust");
    expect(series.slugs).toEqual(["p1", "p2"]);
    expect(series.parts.map(({ number, name }) => `${number} ${name}`)).toEqual(["1 From source to tokens", "2 Sharding the parse"]);
  });

  it("leaves out a series with no part in the topic", () => {
    expect(seriesInTopic([record([part(1, "distributed", "Raft")])], "rust")).toEqual([]);
  });
});

describe("stripContext", () => {
  const post = (slug: string, readingMin: number) => ({ slug, title: slug, summary: null, date: null, readingMin, tags: [] });
  const posts = [post("a", 10), post("b", 20), post("c", 15)];
  const series = [{ slug: "s", name: "S", slugs: ["a", "b"] }];

  it("counts a series as in progress once a part is touched and not all are read", () => {
    const context = stripContext(posts, series, new Set(["a"]), new Set());
    expect(context).toEqual({ inSeries: 2, seriesStarted: 1, averageMinutes: 15 });
  });

  it("does not count a finished or untouched series", () => {
    expect(stripContext(posts, series, new Set(["a", "b"]), new Set()).seriesStarted).toBe(0);
    expect(stripContext(posts, series, new Set(), new Set()).seriesStarted).toBe(0);
  });
});

describe("agoLabel", () => {
  const today = new Date("2026-12-21T10:00:00Z");

  it("names days, weeks and months", () => {
    expect(agoLabel("2026-12-21", today)).toBe("today");
    expect(agoLabel("2026-12-18", today)).toBe("3 days ago");
    expect(agoLabel("2026-11-02", today)).toBe("7 weeks ago");
    expect(agoLabel("2026-05-01", today)).toBe("7 months ago");
  });
});

describe("topicCards", () => {
  const rail = buildTopicRail(posts, topics);

  it("says what each topic holds: three top tags, total minutes and the newest post", () => {
    const [rust] = topicCards(posts, [], rail, "posts");
    expect(rust).toMatchObject({ key: "rust", count: 4, totalMinutes: 20 });
    expect(rust.recent[0].slug).toBe("queue");
    expect(rust.tags).toEqual(["async", "unsafe", "atomics"]);
  });

  it("sorts by newest post or by name, and keeps the biggest-first order otherwise", () => {
    expect(topicCards(posts, [], rail, "posts").map((c) => c.key)).toEqual(["rust", "distributed", "infosec"]);
    expect(topicCards(posts, [], rail, "newest").map((c) => c.key)).toEqual(["rust", "distributed", "infosec"]);
    expect(topicCards(posts, [], rail, "az").map((c) => c.label)).toEqual(["Distributed systems", "infosec", "Rust"]);
  });

  it("falls back to Most posts for a sort it does not know", () => {
    expect(parseTopicSort("az")).toBe("az");
    expect(parseTopicSort("random")).toBe("posts");
    expect(parseTopicSort(undefined)).toBe("posts");
  });
});

describe("splitForIndex", () => {
  const ranks = (count: number) => Array.from({ length: count }, (_, i) => i + 1);

  it("keeps every topic a band up to eight, then only the first five", () => {
    expect(splitForIndex(ranks(8))).toEqual({ bands: ranks(8), rows: [] });
    expect(splitForIndex(ranks(9))).toEqual({ bands: [1, 2, 3, 4, 5], rows: [6, 7, 8, 9] });
  });
});

describe("weeklyPosts", () => {
  const today = new Date("2026-12-22T02:00:00Z");

  it("puts today and the six days before it in the last week", () => {
    expect(weeklyPosts(["2026-12-22", "2026-12-16", "2026-12-15"], today, 3)).toEqual([0, 1, 2]);
  });

  it("leaves out posts older than the window, dated ahead or without a date", () => {
    expect(weeklyPosts(["2026-11-01", "2026-12-23", null], today, 3)).toEqual([0, 0, 0]);
  });
});

describe("rankTopics", () => {
  it("numbers topics in the order given, and a search keeps each number", () => {
    const cards = topicCards(posts, [], buildTopicRail(posts, topics), "az");
    const ranked = rankTopics(cards, posts, new Date("2026-12-22T00:00:00Z"));
    expect(ranked.map((topic) => topic.rank)).toEqual([1, 2, 3]);
    expect(searchTopics(ranked, "rust").topics.map((topic) => topic.rank)).toEqual([3]);
  });
});

describe("searchTopics", () => {
  const cards = topicCards(posts, [], buildTopicRail(posts, topics), "posts");

  it("finds a topic by its name or description and a tag by part of its name", () => {
    expect(searchTopics(cards, "consensus").topics.map((c) => c.key)).toEqual(["distributed"]);
    const found = searchTopics(cards, "#sync");
    expect(found.tags).toEqual([{ tag: "async", topicKey: "rust", topicLabel: "Rust", color: expect.any(String), count: 2 }]);
  });

  it("lists a tag used under several topics once, under the one that uses it most", () => {
    const card = (key: string, count: number) => ({ ...cards[0], key, label: key, tagCounts: [{ tag: "shared", count }] });
    expect(allTags([card("a", 1), card("b", 3)])).toMatchObject([{ tag: "shared", topicKey: "b", count: 3 }]);
  });

  it("returns every topic and no tags for an empty search", () => {
    expect(searchTopics(cards, "  ").topics).toHaveLength(3);
    expect(searchTopics(cards, "").tags).toEqual([]);
  });
});

describe("bestTopicHref", () => {
  const cards = topicCards(posts, [], buildTopicRail(posts, topics), "posts");

  it("prefers the result named exactly as typed, and reads a leading # as asking for a tag", () => {
    expect(bestTopicHref(cards, "rust")).toBe("/topics/rust");
    expect(bestTopicHref(cards, "#raft")).toBe("/topics?tag=raft");
    expect(bestTopicHref(cards, "tokio")).toBe("/topics?tag=tokio");
  });

  it("goes nowhere for an empty or unknown query", () => {
    expect(bestTopicHref(cards, " # ")).toBeNull();
    expect(bestTopicHref(cards, "kafka")).toBeNull();
  });
});
