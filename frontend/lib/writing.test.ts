import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import {
  DEFAULT_QUERY,
  activityGrid,
  activityTotal,
  groupByMonth,
  formatHoursMinutes,
  groupByYear,
  heatLevel,
  paginate,
  parseWritingQuery,
  readingStats,
  selectPosts,
  runsByPage,
  splitPinned,
  weekEnd,
  weeklyActivity,
  writingHref,
  writingTiles,
  lastTwelveMonths,
} from "./writing";

function post(slug: string, date: string, min: number, metadata: Record<string, unknown> = {}): PostItem {
  return { slug, title: slug, summary: null, reading_min: min, date, updated: date, metadata };
}

const posts = [
  post("queue", "2026-10-29", 18, { topic: "rust", tags: ["atomics"] }),
  post("raft", "2026-10-26", 14, { topic: "distributed" }),
  post("skip", "2025-10-21", 7, { topic: "rust" }),
];
const nobody = { history: {}, saved: new Set<string>() };

describe("writing query", () => {
  it("round-trips through the address and drops defaults", () => {
    const query = parseWritingQuery(new URLSearchParams("topic=Rust&state=saved&view=grid&page=2&sort=bogus"));
    expect(query).toEqual({ ...DEFAULT_QUERY, topic: "rust", state: "saved", view: "grid", page: 2 });
    expect(writingHref(DEFAULT_QUERY, {})).toBe("/writing");
  });

  it("returns to page 1 when a filter changes, but not when the view or page does", () => {
    const onPage3 = { ...DEFAULT_QUERY, page: 3 };
    expect(writingHref(onPage3, { topic: "rust" })).toBe("/writing?topic=rust");
    expect(writingHref(onPage3, { view: "grid" })).toBe("/writing?view=grid&page=3");
  });
});

describe("selectPosts", () => {
  it("filters by topic, tag, text and length, newest first", () => {
    expect(selectPosts(posts, { ...DEFAULT_QUERY, topic: "rust" }, nobody).map((p) => p.slug)).toEqual(["queue", "skip"]);
    expect(selectPosts(posts, { ...DEFAULT_QUERY, tag: "ATOMICS" }, nobody).map((p) => p.slug)).toEqual(["queue"]);
    expect(selectPosts(posts, { ...DEFAULT_QUERY, q: "raf" }, nobody).map((p) => p.slug)).toEqual(["raft"]);
    expect(selectPosts(posts, { ...DEFAULT_QUERY, length: "short" }, nobody).map((p) => p.slug)).toEqual(["skip"]);
    expect(selectPosts(posts, { ...DEFAULT_QUERY, length: "long" }, nobody).map((p) => p.slug)).toEqual(["queue"]);
  });

  it("filters by what this reader has done", () => {
    const reader = {
      history: { queue: { percent: 100, updatedAt: 1 }, raft: { percent: 40, updatedAt: 2 } },
      saved: new Set(["skip"]),
    };
    const slugs = (state: typeof DEFAULT_QUERY.state) =>
      selectPosts(posts, { ...DEFAULT_QUERY, state }, reader).map((p) => p.slug);
    expect(slugs("read")).toEqual(["queue"]);
    expect(slugs("started")).toEqual(["raft"]);
    expect(slugs("unread")).toEqual(["skip"]);
    expect(slugs("saved")).toEqual(["skip"]);
  });
});

describe("paginate", () => {
  it("clamps a page past the end to the last page", () => {
    const page = paginate([1, 2, 3, 4, 5], 9, 2);
    expect(page).toEqual({ items: [5], page: 3, pages: 3, from: 5, to: 5, total: 5 });
    expect(paginate([], 1, 2)).toMatchObject({ pages: 1, from: 0, to: 0 });
  });
});

describe("runsByPage", () => {
  it("cuts a month where a later page begins, and not at the list's own start", () => {
    expect(runsByPage(["a", "b", "c"], 0, 2)).toEqual([{ opens: null, posts: ["a", "b"] }, { opens: 2, posts: ["c"] }]);
    expect(runsByPage(["d", "e"], 3, 2)).toEqual([{ opens: null, posts: ["d"] }, { opens: 4, posts: ["e"] }]);
  });

  it("marks a month that starts exactly on a page", () => {
    expect(runsByPage(["c"], 2, 2)).toEqual([{ opens: 2, posts: ["c"] }]);
  });
});

describe("groupByYear", () => {
  it("starts a group at each change of year", () => {
    expect(groupByYear(posts).map((g) => [g.year, g.posts.length])).toEqual([["2026", 2], ["2025", 1]]);
  });
});

describe("writingTiles", () => {
  it("counts read, started and this year's posts", () => {
    const reader = { history: { queue: { percent: 95, updatedAt: 1 }, raft: { percent: 10, updatedAt: 1 } }, saved: new Set<string>() };
    const tiles = writingTiles(posts, reader, new Date("2026-11-15T00:00:00Z"));
    expect(tiles).toMatchObject({ posts: 3, since: "2025-10-21", read: 1, started: 1, thisYear: 2 });
    expect(tiles.perMonth).toBeCloseTo(2 / 11);
  });
});

describe("kind filter", () => {
  const inSeries = { ...post("part", "2026-10-01", 5, { topic: "rust" }), series: { slug: "s", name: "S", part: 1, total: 2 } } as unknown as PostItem;
  it("separates series parts from standalone posts", () => {
    const all = [...posts, inSeries];
    expect(selectPosts(all, { ...DEFAULT_QUERY, kind: "series" }, nobody).map((p) => p.slug)).toEqual(["part"]);
    expect(selectPosts(all, { ...DEFAULT_QUERY, kind: "standalone" }, nobody)).toHaveLength(3);
  });
});

describe("a heatmap week", () => {
  it("keeps only the posts published from its Monday to its Sunday", () => {
    const week = { ...DEFAULT_QUERY, week: "2026-10-26" };
    expect(selectPosts(posts, week, nobody).map((p) => p.slug)).toEqual(["queue", "raft"]);
    expect(selectPosts(posts, { ...DEFAULT_QUERY, week: "2026-10-27" }, nobody).map((p) => p.slug)).toEqual(["queue"]);
    expect(weekEnd("2026-10-26")).toBe("2026-11-01");
  });

  it("ignores a week in the address that is not a day, and keeps a real one in the link", () => {
    expect(parseWritingQuery(new URLSearchParams("week=soon")).week).toBeNull();
    expect(parseWritingQuery(new URLSearchParams("week=2026-13-45")).week).toBeNull();
    expect(writingHref(DEFAULT_QUERY, { week: "2026-10-26" })).toBe("/writing?week=2026-10-26");
  });
});

describe("groupByMonth", () => {
  it("starts a group when the month changes", () => {
    expect(groupByMonth(posts).map((g) => [g.month, g.posts.length])).toEqual([["2026-10", 2], ["2025-10", 1]]);
  });
});

describe("activityGrid", () => {
  const grid = activityGrid(posts, new Date("2026-11-02T10:00:00Z"));
  it("ends on today with weeks starting Monday", () => {
    expect(grid).toHaveLength(53);
    expect(grid[0][0].date).toBe("2025-11-03");
    const lastWeek = grid[52];
    expect(lastWeek[lastWeek.length - 1].date).toBe("2026-11-02");
    expect(lastWeek).toHaveLength(1);
  });
  it("counts posts on their day and drops those older than the grid", () => {
    expect(grid.flat().find((c) => c.date === "2026-10-29")?.count).toBe(1);
    expect(activityTotal(grid)).toBe(2);
  });
  it("names the topic a day's posts are in, for the cell's colour", () => {
    expect(grid.flat().find((c) => c.date === "2026-10-29")?.topic).toBe("rust");
    expect(grid.flat().find((c) => c.date === "2026-10-30")?.topic).toBeNull();
  });
});

describe("splitPinned", () => {
  it("leads with Home's featured order, limited to the first three, and drops them from the rest", () => {
    const four = [post("a", "2026-01-04", 1), post("b", "2026-01-03", 1), post("c", "2026-01-02", 1), post("d", "2026-01-01", 1)];
    const { pinned, rest } = splitPinned(four, ["c", "a", "d", "b"]);
    expect(pinned.map((p) => p.slug)).toEqual(["c", "a", "d"]);
    expect(rest.map((p) => p.slug)).toEqual(["b"]);
  });

  it("pins nothing that the filters or an unpublish removed from the selection", () => {
    const { pinned, rest } = splitPinned([post("a", "2026-01-04", 1)], ["gone", "a"]);
    expect(pinned.map((p) => p.slug)).toEqual(["a"]);
    expect(rest).toEqual([]);
  });
});

describe("formatHoursMinutes", () => {
  it("prints hours with two-digit minutes, and bare minutes under an hour", () => {
    expect(formatHoursMinutes(192)).toBe("3h 12m");
    expect(formatHoursMinutes(125)).toBe("2h 05m");
    expect(formatHoursMinutes(45)).toBe("45m");
    expect(formatHoursMinutes(0)).toBe("0m");
  });
});

describe("readingStats", () => {
  it("counts only finished posts, and the minutes they took", () => {
    const history = { queue: { percent: 100, updatedAt: 1 }, raft: { percent: 40, updatedAt: 2 } };
    expect(readingStats(posts, history)).toEqual({ posts: posts.length, read: 1, readMinutes: 18 });
  });
});

describe("weeklyActivity", () => {
  // Wednesday 2026-12-16: its week began Monday the 14th.
  const today = new Date("2026-12-16T12:00:00Z");
  const at = (iso: string) => new Date(iso).getTime();

  it("puts this week last and an earlier Sunday in the week before", () => {
    const counts = weeklyActivity([at("2026-12-15T09:00:00Z"), at("2026-12-13T23:00:00Z"), at("2026-12-14T00:00:00Z")], today, 4);
    expect(counts).toEqual([0, 0, 1, 2]);
  });

  it("drops what is older than the strip or still in the future", () => {
    expect(weeklyActivity([at("2026-01-01T00:00:00Z"), at("2026-12-18T00:00:00Z")], today, 4)).toEqual([0, 0, 0, 0]);
  });
});

describe("heatLevel", () => {
  it("steps from none to three and stops", () => {
    expect([0, 1, 2, 3, 9].map(heatLevel)).toEqual([0, 1, 2, 3, 3]);
  });
});

describe("lastTwelveMonths", () => {
  it("counts posts per month up to today, oldest first, and ignores older or future ones", () => {
    const dated = (date: string) => post(date, date, 5, {});
    const counts = lastTwelveMonths([dated("2026-11-02"), dated("2026-11-20"), dated("2025-12-01"), dated("2025-11-30"), dated("2027-01-01")], new Date("2026-11-15T00:00:00Z"));
    expect(counts[11]).toBe(2);
    expect(counts[0]).toBe(1);
    expect(counts.reduce((a, b) => a + b, 0)).toBe(3);
  });
});
