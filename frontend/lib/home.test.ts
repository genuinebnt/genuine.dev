import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import {
  featuredRow,
  featuredSlots,
  filterPosts,
  isNewPost,
  newestNewPosts,
  relativeDays,
  weeklyDensity,
  writingSinceLine,
} from "./home";

function post(slug: string, date: string | null, metadata: Record<string, unknown> = {}, reading_min = 5): PostItem {
  return { slug, title: slug, summary: null, reading_min, date, updated: date ?? "2026-01-01", metadata };
}

const NOW = new Date("2026-11-01T12:00:00Z");

describe("writingSinceLine", () => {
  it("names the first year and how long ago the newest post went out", () => {
    const posts = [post("a", "2024-03-02"), post("b", "2026-10-29"), post("c", null)];
    expect(writingSinceLine(posts, NOW)).toBe("Articles since 2024 · last post 3 days ago");
  });

  it("is absent before any dated post", () => {
    expect(writingSinceLine([post("a", null)], NOW)).toBeNull();
  });
});

describe("relativeDays", () => {
  it("counts calendar days, then weeks, then months", () => {
    expect(relativeDays("2026-11-01T01:00:00Z", NOW)).toBe("today");
    expect(relativeDays("2026-10-31", NOW)).toBe("yesterday");
    expect(relativeDays("2026-10-11", NOW)).toBe("3 weeks ago");
    expect(relativeDays("2026-06-01", NOW)).toBe("5 months ago");
  });
});

describe("featuredRow", () => {
  const posts = [
    post("new-unpicked", "2026-10-30"),
    post("old-pick", "2026-01-01"),
    post("new-pick", "2026-09-01"),
    post("older", "2026-02-01"),
  ];

  it("leads with the first pick in the owner's order, not the newest", () => {
    const row = featuredRow(posts, ["old-pick", "new-pick"]);
    expect(row?.lead.slug).toBe("old-pick");
    expect(row?.side.map((p) => p.slug)).toEqual(["new-pick", "new-unpicked", "older"]);
  });

  it("marks which cards are picks and which the newest posts filled in", () => {
    const slots = featuredSlots(posts, ["new-pick"]);
    expect(slots.map((s) => [s.post.slug, s.picked])).toEqual([
      ["new-pick", true],
      ["new-unpicked", false],
      ["older", false],
      ["old-pick", false],
    ]);
  });

  it("skips picks that are no longer published and repeated slugs", () => {
    const row = featuredRow(posts, ["deleted-draft", "older", "older"]);
    expect(row?.lead.slug).toBe("older");
    expect(row?.side.map((p) => p.slug)).toEqual(["new-unpicked", "new-pick", "old-pick"]);
  });

  it("shows only the first four picks", () => {
    const many = ["a", "b", "c", "d", "e"].map((slug) => post(slug, "2026-01-01"));
    expect(featuredSlots(many, ["a", "b", "c", "d", "e"]).map((s) => s.post.slug)).toEqual(["a", "b", "c", "d"]);
  });

  it("is null with no posts, which is the empty Home", () => {
    expect(featuredRow([], ["a"])).toBeNull();
  });
});

describe("weeklyDensity", () => {
  it("scales each week against the busiest one and ignores other years", () => {
    const posts = [post("a", "2026-01-01"), post("b", "2026-01-03"), post("c", "2026-01-09"), post("d", "2025-01-01")];
    const weeks = weeklyDensity(posts, 2026);
    expect(weeks).toHaveLength(53);
    expect(weeks.slice(0, 3)).toEqual([90, 45, 0]);
  });
});

describe("filterPosts", () => {
  const posts = [
    post("raft", "2026-10-26", { topic: "distributed", tags: ["consensus"] }, 14),
    post("queue", "2026-10-29", { topic: "rust", glyph: "compare_exchange\nok" }, 18),
    post("pin", "2026-09-09", { topic: "rust" }, 13),
  ];

  it("matches tags and code glyphs, not only titles", () => {
    expect(filterPosts(posts, { query: "CONSENSUS", topic: null, sort: "newest" }).map((p) => p.slug)).toEqual(["raft"]);
    expect(filterPosts(posts, { query: "compare_ex", topic: null, sort: "newest" }).map((p) => p.slug)).toEqual(["queue"]);
  });

  it("narrows to a topic and sorts", () => {
    expect(filterPosts(posts, { query: "", topic: "rust", sort: "oldest" }).map((p) => p.slug)).toEqual(["pin", "queue"]);
    expect(filterPosts(posts, { query: "", topic: null, sort: "shortest" }).map((p) => p.slug)).toEqual(["pin", "raft", "queue"]);
  });
});

describe("newestNewPosts", () => {
  it("marks the three newest at most, and none that is older than two weeks", () => {
    const now = new Date("2026-12-20T12:00:00Z");
    const dated = (slug: string, date: string) => post(slug, date);
    const recent = ["19", "18", "17", "16"].map((day) => dated(`d${day}`, `2026-12-${day}T08:00:00Z`));
    expect([...newestNewPosts(recent, now)]).toEqual(["d19", "d18", "d17"]);
    expect([...newestNewPosts([dated("old", "2026-11-01T08:00:00Z"), recent[3]], now)]).toEqual(["d16"]);
  });
});

describe("isNewPost", () => {
  const now = new Date("2026-12-20T12:00:00Z");
  it("is new for two weeks after publishing and never for an undated post", () => {
    expect(isNewPost("2026-12-10T08:00:00Z", now)).toBe(true);
    expect(isNewPost("2026-12-01T08:00:00Z", now)).toBe(false);
    expect(isNewPost(null, now)).toBe(false);
  });
});
