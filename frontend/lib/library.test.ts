import { describe, expect, it } from "vitest";
import type { AdminItem } from "./admin/types";
import {
  rangeBetween,
  collectionCounts,
  filterRows,
  formatCount,
  libraryTiles,
  relativeTime,
  seriesMatches,
  sortRows,
  trendPercent,
  upNext,
  withViews,
  type LibraryRow,
} from "./library";

const NOW = new Date(2026, 10, 1, 12);

function item(over: Partial<AdminItem>): AdminItem {
  return {
    slug: "a",
    title: "A",
    kind: "post",
    status: "draft",
    published_at: null,
    scheduled_at: null,
    updated_at: NOW.toISOString(),
    reading_min: 5,
    series: null,
    metadata: {},
    ...over,
  };
}

const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000).toISOString();

describe("libraryTiles", () => {
  it("counts this month's posts, stale drafts and the next scheduled time", () => {
    const tiles = libraryTiles(
      [
        item({ slug: "new", status: "published", published_at: new Date(2026, 10, 1, 8).toISOString() }),
        item({ slug: "old", status: "published", published_at: daysAgo(40) }),
        item({ slug: "fresh", updated_at: daysAgo(2) }),
        item({ slug: "stale", updated_at: daysAgo(16) }),
        item({ slug: "later", status: "scheduled", scheduled_at: new Date(2026, 10, 12, 9).toISOString() }),
        item({ slug: "soon", status: "scheduled", scheduled_at: new Date(2026, 10, 3, 9).toISOString() }),
      ],
      NOW,
    );
    expect(tiles).toEqual({
      published: 2,
      publishedThisMonth: 1,
      drafts: 2,
      staleDrafts: 1,
      scheduled: 2,
      nextScheduledAt: new Date(2026, 10, 3, 9).toISOString(),
    });
  });
});

it("orders the up-next list soonest first", () => {
  const rows = [
    item({ slug: "b", status: "scheduled", scheduled_at: new Date(2026, 10, 12).toISOString() }),
    item({ slug: "a", status: "scheduled", scheduled_at: new Date(2026, 10, 3).toISOString() }),
  ];
  expect(upNext(rows).map((r) => r.slug)).toEqual(["a", "b"]);
});

describe("filter and sort", () => {
  const rows: LibraryRow[] = withViews(
    [
      item({ slug: "raft", title: "Raft leader election", status: "published", metadata: { topic: "distributed" } }),
      item({ slug: "queue", title: "Lock-free queue", status: "published", metadata: { tags: ["rust"] } }),
      item({ slug: "pacelc", title: "PACELC in practice", metadata: { topic: "distributed" } }),
    ],
    {
      documents: [
        { slug: "raft", views: 2914, views_30d: 300, read_to_end: 41 },
        { slug: "queue", views: 1874, views_30d: 120, read_to_end: null },
      ],
      views_30d: 420,
      views_previous_30d: 380,
    },
  );

  it("filters by status and by title, topic or tag", () => {
    expect(filterRows(rows, "published", "").map((r) => r.slug)).toEqual(["raft", "queue"]);
    expect(filterRows(rows, "all", "distributed").map((r) => r.slug)).toEqual(["raft", "pacelc"]);
    expect(filterRows(rows, "all", "rust").map((r) => r.slug)).toEqual(["queue"]);
  });

  it("sorts by views with unviewed documents last", () => {
    expect(sortRows(rows, "views").map((r) => r.slug)).toEqual(["raft", "queue", "pacelc"]);
  });
});

it("formats relative times the way the board does", () => {
  expect(relativeTime(new Date(NOW.getTime() - 4000).toISOString(), NOW)).toBe("4 s ago");
  expect(relativeTime(new Date(NOW.getTime() - 2 * 3_600_000).toISOString(), NOW)).toBe("2 h ago");
  expect(relativeTime(daysAgo(1), NOW)).toBe("yesterday");
  expect(relativeTime(daysAgo(16), NOW)).toBe("16 d ago");
  expect(relativeTime(new Date(2026, 9, 1).toISOString(), NOW)).toBe("Oct 1");
});

it("formats counts and trends", () => {
  expect(formatCount(48_210)).toBe("48.2k");
  expect(formatCount(1874)).toBe("1,874");
  expect(trendPercent(111, 100)).toBe(11);
  expect(trendPercent(5, 0)).toBeNull();
});

describe("series in the Library", () => {
  const raft = (part: number) => ({ slug: "raft", name: "Raft", part, label: null });

  it("counts series, not the posts in them", () => {
    const counts = collectionCounts([
      item({ slug: "a", series: raft(1) }),
      item({ slug: "b", series: raft(2) }),
      item({ slug: "c" }),
    ]);
    expect(counts.series).toBe(1);
    expect(counts.posts).toBe(3);
  });

  it("matches a series by its name, or by a part passing both search and status", () => {
    const parts = withViews([item({ slug: "elect", title: "Leader election", status: "draft", series: raft(1) })], null);
    expect(seriesMatches("Raft", parts, "all", "raft")).toBe(true);
    expect(seriesMatches("Raft", parts, "draft", "leader")).toBe(true);
    expect(seriesMatches("Raft", parts, "published", "")).toBe(false);
    expect(seriesMatches("Raft", parts, "draft", "raft")).toBe(false);
  });
});

describe("rangeBetween", () => {
  const order = ["a", "b", "c", "d"];
  it("selects inclusively in either direction", () => {
    expect(rangeBetween(order, "b", "d")).toEqual(["b", "c", "d"]);
    expect(rangeBetween(order, "d", "b")).toEqual(["b", "c", "d"]);
  });
  it("falls back to the clicked row when the anchor is off this page", () => {
    expect(rangeBetween(order, "z", "c")).toEqual(["c"]);
  });
});
