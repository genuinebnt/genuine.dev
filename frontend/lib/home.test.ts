import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import {
  featuredRow,
  filterPosts,
  relativeDays,
  seriesCaption,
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

describe("seriesCaption", () => {
  it("joins the part labels, numbers an unlabelled part, and marks planned parts", () => {
    const series = {
      parts: [
        { part: 1, label: "queue" },
        { part: 2, label: null },
      ],
      planned_parts: ["stack"],
    };
    expect(seriesCaption(series)).toBe("queue → part 2 → (soon) stack");
  });
});
