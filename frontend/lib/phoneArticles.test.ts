import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import { articlesPageAt, filterWords, postGroups, showsEverything, yearsOfPosts } from "./phoneArticles";
import { DEFAULT_QUERY } from "./writing";

const post = (date: string | null) => ({ slug: `p-${date}`, title: "A post", summary: null, date, reading_min: 5, metadata: {} }) as unknown as PostItem;

describe("articlesPageAt", () => {
  it("reads the page from the address", () => {
    const at = (path: string, search = "") => articlesPageAt(path, new URLSearchParams(search));
    expect([at("/topics"), at("/writing"), at("/writing", "at=most"), at("/writing", "topic=web")]).toEqual([0, 1, 2, 1]);
  });
});

describe("filterWords", () => {
  it("says what is shown, and only what differs from the plain list", () => {
    expect(filterWords(DEFAULT_QUERY)).toBe("All posts");
    expect(filterWords({ ...DEFAULT_QUERY, topic: "web" }, "Web")).toBe("Web");
    expect(filterWords({ ...DEFAULT_QUERY, topic: "web", state: "unread" }, "Web")).toBe("Unread, Web");
    expect(filterWords({ ...DEFAULT_QUERY, state: "unread", length: "short", sort: "oldest" })).toBe("Unread, short, oldest first");
    expect(filterWords({ ...DEFAULT_QUERY, sort: "shortest" })).toBe("Shortest first");
    expect(filterWords({ ...DEFAULT_QUERY, tag: "cache" })).toBe("#cache");
  });
});

it("a different drawing of the list is still every post", () => {
  expect(showsEverything({ ...DEFAULT_QUERY, view: "time", page: 3 })).toBe(true);
  expect(showsEverything({ ...DEFAULT_QUERY, topic: "web" })).toBe(false);
});

describe("postGroups", () => {
  it("names the year only where it is not the newest one", () => {
    const groups = postGroups([post("2026-01-04"), post("2025-12-30"), post(null)], "newest");
    expect(groups.map(({ name }) => name)).toEqual(["January", "December 2025", "Undated"]);
  });
  it("puts a list ordered by length under one heading", () => {
    expect(postGroups([post("2026-01-04"), post("2025-12-30")], "shortest").map(({ name, posts }) => [name, posts.length])).toEqual([["Shortest first", 2]]);
  });
});

it("counts every month of a year, empty ones too", () => {
  const [year] = yearsOfPosts([post("2026-03-04"), post("2026-03-01"), post("2026-01-04")]);
  expect(year.total).toBe(3);
  expect(year.months.map(({ count }) => count).slice(0, 4)).toEqual([1, 0, 2, 0]);
});
