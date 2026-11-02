import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import type { Topic } from "./topic";
import {
  buildTopicRail,
  filterRail,
  postsInTopic,
  popularIn,
  postsWithEveryTag,
  relatedTopics,
  selectedTags,
  startHere,
  tagCounts,
  tagQuery,
  topicForTag,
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
