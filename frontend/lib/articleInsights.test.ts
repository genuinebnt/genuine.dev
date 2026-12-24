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
    const topic = articleInsights(posts, [], { a: { percent: 100, updatedAt: NOW } }, { labelOf: () => "Rust language" }).find((i) => i.kind === "topic");
    expect(topic?.headline).toBe("1 post left in Rust language");
  });

  it("always shows three, however much was read and however few posts there are", () => {
    const today = new Date(NOW);
    const readAll = Object.fromEntries(posts.map(({ slug }) => [slug, { percent: 100, updatedAt: NOW }]));
    for (const [list, history] of [[posts, {}], [posts, readAll], [[posts[0]], {}], [[posts[0]], readAll], [[], {}]] as const) {
      expect(articleInsights([...list], [], history, { today }).length).toBe(list.length === 0 ? 2 : 3);
    }
  });

  it("puts what is only good to know after what follows from the reading, and says which it is", () => {
    const cards = articleInsights(posts, [], { a: { percent: 40, updatedAt: NOW } }, { today: new Date(NOW) });
    expect(cards.map((card) => Boolean(card.calm))).toEqual([...cards.map((card) => Boolean(card.calm))].sort());
    expect(cards[0].kind).toBe("resume");
  });

  it("never leads to the same page twice", () => {
    for (let day = 0; day < 7; day += 1) {
      const hrefs = articleInsights(posts, [series(["a", "b"])], {}, { today: new Date(NOW + day * 86_400_000) }).map((card) => card.action.href);
      expect(new Set(hrefs).size).toBe(3);
    }
  });

  it("changes what fills the free places from day to day", () => {
    const history = Object.fromEntries(posts.map(({ slug }) => [slug, { percent: 100, updatedAt: NOW - 40 * 86_400_000 }]));
    const onDay = (day: number) => articleInsights(posts, [], history, { today: new Date(NOW + day * 86_400_000) }).map((card) => card.key).join();
    expect(new Set([0, 1, 2, 3].map(onDay)).size).toBeGreaterThan(1);
  });

  it("offers a finished post again only after two weeks", () => {
    const read = (days: number) => ({ a: { percent: 100, updatedAt: NOW - days * 86_400_000 } });
    const kinds = (days: number) => articleInsights([posts[0]], [], read(days), { today: new Date(NOW) }).map((card) => card.kind);
    expect(kinds(3)).not.toContain("again");
    expect(kinds(20)).toContain("again");
  });

  it("shows at most three, best first", () => {
    const history = { a: { percent: 100, updatedAt: NOW - 1000 }, b: { percent: 50, updatedAt: NOW } };
    const kinds = articleInsights(posts, [series(["a", "c"])], history).map((i) => i.kind);
    expect(kinds).toHaveLength(3);
    expect(kinds[0]).toBe("resume");
  });
});
