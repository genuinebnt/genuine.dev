import { describe, expect, it } from "vitest";
import type { PostItem } from "./api";
import { articleInsights } from "./articleInsights";
import type { SeriesRecord } from "./series";

const post = (slug: string, date: string, reading_min = 8, topic = "rust"): PostItem =>
  ({ slug, title: slug.toUpperCase(), date, reading_min, metadata: { topic } }) as unknown as PostItem;

const series = (slugs: string[]): SeriesRecord =>
  ({ slug: "s", name: "Caching", parts: slugs.map((slug, i) => ({ slug, title: slug, part: i + 1 })) }) as unknown as SeriesRecord;

const NOW = Date.parse("2026-12-20T10:00:00Z");

describe("articleInsights", () => {
  const posts = [post("a", "2026-12-01", 10), post("b", "2026-12-05", 10), post("c", "2026-12-10", 3, "db"), post("d", "2026-12-19", 6, "db")];

  it("points a reader with no history at the newest post", () => {
    const [first, second] = articleInsights(posts, [], {});
    expect(first.kind).toBe("start");
    expect(first.action.href).toContain("d");
    expect(second.kind).toBe("short");
  });

  it("offers to finish the most recently started post, with the minutes left", () => {
    const [first] = articleInsights(posts, [], { a: { percent: 40, updatedAt: NOW - 1000 }, b: { percent: 60, updatedAt: NOW } });
    expect(first.kind).toBe("resume");
    expect(first.action.href).toContain("b");
    expect(first.evidence).toBe("60% read · 4 min left");
  });

  it("names the next part of a series once one part is read, unless it is the post being resumed", () => {
    const history = { a: { percent: 100, updatedAt: NOW } };
    expect(articleInsights(posts, [series(["a", "b"])], history).find((i) => i.kind === "series")?.evidence).toBe("1 of 2 parts read");
    const resuming = { ...history, b: { percent: 30, updatedAt: NOW } };
    expect(articleInsights(posts, [series(["a", "b"])], resuming).some((i) => i.kind === "series")).toBe(false);
  });

  it("counts posts newer than the last visit that were never opened", () => {
    const fresh = articleInsights(posts, [], { a: { percent: 100, updatedAt: Date.parse("2026-12-06T00:00:00Z") } }).find((i) => i.kind === "fresh");
    expect(fresh?.headline).toBe("2 new posts since you last read");
  });

  it("names a topic part way through by its label", () => {
    const topic = articleInsights(posts, [], { a: { percent: 100, updatedAt: NOW } }, () => "Rust language").find((i) => i.kind === "topic");
    expect(topic?.headline).toBe("1 post left in Rust language");
  });

  it("shows at most three, best first", () => {
    const history = { a: { percent: 100, updatedAt: NOW - 1000 }, b: { percent: 50, updatedAt: NOW } };
    const kinds = articleInsights(posts, [series(["a", "c"])], history).map((i) => i.kind);
    expect(kinds).toHaveLength(3);
    expect(kinds[0]).toBe("resume");
  });
});
