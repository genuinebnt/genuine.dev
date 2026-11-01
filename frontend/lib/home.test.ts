import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import {
  continueItems,
  featuredRow,
  filterPosts,
  relativeDays,
  seriesStage,
  weeklyDensity,
  writingSinceLine,
} from "./home";

function post(slug: string, date: string | null, metadata: Record<string, unknown> = {}, reading_min = 5): PostItem {
  return { slug, title: slug, summary: null, reading_min, date, metadata };
}

const NOW = new Date("2026-11-01T12:00:00Z");

describe("writingSinceLine", () => {
  it("names the first year and how long ago the newest post went out", () => {
    const posts = [post("a", "2024-03-02"), post("b", "2026-10-29"), post("c", null)];
    expect(writingSinceLine(posts, NOW)).toBe("Writing since 2024 · last post 3 days ago");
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
  it("leads with the newest pinned post and fills the side from unpinned ones", () => {
    const posts = [
      post("new-unpinned", "2026-10-30"),
      post("old-pin", "2026-01-01", { featured: true }),
      post("new-pin", "2026-09-01", { featured: true }),
      post("older", "2026-02-01"),
    ];
    const row = featuredRow(posts);
    expect(row?.lead.slug).toBe("new-pin");
    expect(row?.side.map((p) => p.slug)).toEqual(["old-pin", "new-unpinned", "older"]);
  });

  it("is null with no posts, which is the empty Home", () => {
    expect(featuredRow([])).toBeNull();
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

describe("seriesStage", () => {
  const series = {
    parts: [
      { slug: "p1", reading_min: 18 },
      { slug: "p2", reading_min: 15 },
      { slug: "p3", reading_min: 15 },
    ],
    planned_parts: ["stack"],
  };

  it("marks the first unread part current while reading, and counts what's left", () => {
    const progress: Record<string, number> = { p1: 100, p2: 40 };
    const stage = seriesStage(series, (slug) => progress[slug] ?? null);
    expect(stage.phase).toBe("reading");
    expect(stage.read).toBe(1);
    expect(stage.parts).toEqual(["read", "current", "unread", "planned"]);
    expect(stage.minutesLeft).toBe(9 + 15);
  });

  it("is ahead before any part is opened, and done once every published part is read", () => {
    expect(seriesStage(series, () => null).phase).toBe("ahead");
    expect(seriesStage(series, () => 95).phase).toBe("done");
  });
});

describe("continueItems", () => {
  const series = [{ name: "Lock-free", parts: [{ slug: "p1", part: 1 }, { slug: "p2", part: 2 }] }];

  it("lists started posts first, then the next part of a series already begun", () => {
    const progress: Record<string, number> = { p1: 100, bpf: 64 };
    const items = continueItems([{ slug: "bpf", percent: 64 }], series, (s) => progress[s] ?? null, 2);
    expect(items).toEqual([
      { kind: "post", slug: "bpf", percent: 64 },
      { kind: "next", slug: "p2", seriesName: "Lock-free", part: 2, total: 2 },
    ]);
  });

  it("doesn't suggest a series nobody has read a part of, or repeat a started part", () => {
    expect(continueItems([], series, () => null, 2)).toEqual([]);
    const progress: Record<string, number> = { p1: 100, p2: 30 };
    const items = continueItems([{ slug: "p2", percent: 30 }], series, (s) => progress[s] ?? null, 2);
    expect(items).toEqual([{ kind: "post", slug: "p2", percent: 30 }]);
  });
});
