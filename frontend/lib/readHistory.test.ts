import { describe, expect, it } from "vitest";
import { READ_PERCENT, unfinished, withLegacyReads, withProgress } from "./readHistory";

describe("withProgress", () => {
  it("records only forward progress, in whole percent", () => {
    const first = withProgress({}, "a", 41.7, 10);
    expect(first).toEqual({ a: { percent: 41, updatedAt: 10 } });
    expect(withProgress(first!, "a", 41.9, 20)).toBeNull();
    expect(withProgress(first!, "a", 12, 20)).toBeNull();
    expect(withProgress(first!, "a", 140, 30)).toEqual({ a: { percent: 100, updatedAt: 30 } });
  });

  it("moves the place on within one percent of a long article, and never back", () => {
    const first = withProgress({}, "a", 41.2, 10, { y: 900 });
    expect(withProgress(first!, "a", 41.9, 20, { y: 1300 })).toEqual({ a: { percent: 41, updatedAt: 20, place: { y: 1300 } } });
    expect(withProgress(first!, "a", 41.1, 20, { y: 850 })).toBeNull();
  });

  it("ignores opening a page without scrolling", () => {
    expect(withProgress({}, "a", 0, 10)).toBeNull();
  });
});

describe("unfinished", () => {
  it("lists started, unfinished documents, most recent first", () => {
    const history = {
      old: { percent: 30, updatedAt: 1 },
      done: { percent: READ_PERCENT, updatedAt: 5 },
      recent: { percent: 60, updatedAt: 9 },
    };
    expect(unfinished(history).map((d) => d.slug)).toEqual(["recent", "old"]);
    expect(unfinished(history, 1).map((d) => d.slug)).toEqual(["recent"]);
  });
});

describe("withLegacyReads", () => {
  it("adds legacy finished slugs as read without overwriting newer entries", () => {
    const merged = withLegacyReads({ a: { percent: 40, updatedAt: 7 } }, ["a", "b"]);
    expect(merged).toEqual({ a: { percent: 40, updatedAt: 7 }, b: { percent: 100, updatedAt: 0 } });
  });
});
