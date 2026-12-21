import { describe, expect, it } from "vitest";
import type { GraphNode } from "./api";
import { closeBy, readNext, surpriseCandidates, topicCounts, topicMap } from "./discoverFallback";

const node = (slug: string, topic: string, tags: string[], rank = 0.1): GraphNode =>
  ({ slug, title: slug, href: `/${slug}`, topic, tags, rank, reading_min: 3, kind: "post", summary: null, date: null, degree: 0 }) as GraphNode;

const pages = [
  node("a", "rust", ["ownership", "perf"], 0.3),
  node("b", "rust", ["perf"], 0.2),
  node("c", "infosec", ["perf", "linux"], 0.1),
  node("d", "infosec", ["crypto"], 0.5),
  node("e", "systems", [], 0.4),
];

describe("topicMap", () => {
  it("places every page inside the map, the same way every time", () => {
    const first = topicMap(pages);
    expect(first.points).toHaveLength(pages.length);
    expect(first.points.every((p) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1)).toBe(true);
    expect(topicMap(pages)).toEqual(first);
  });

  it("keeps a lone topic's pages together instead of splitting them", () => {
    const { points } = topicMap([node("x", "rust", []), node("y", "rust", [])]);
    expect(Math.abs(points[0].x - points[1].x)).toBeLessThan(0.3);
  });
});

describe("topicCounts", () => {
  it("lists the biggest topic first", () => {
    expect(topicCounts(topicMap(pages).points)[0]).toEqual({ topic: "infosec", count: 2 });
  });
});

describe("surpriseCandidates", () => {
  it("offers other-topic pages that share a tag, most in common first", () => {
    const found = surpriseCandidates(pages[0], pages);
    expect(found.map((c) => c.node.slug)).toEqual(["c"]);
    expect(found[0].shared).toEqual(["perf"]);
  });

  it("falls back to other-topic pages by rank when no tag is shared", () => {
    const found = surpriseCandidates(pages[4], pages);
    expect(found[0].node.slug).toBe("d");
    expect(found[0].shared).toEqual([]);
  });

  it("is empty only when there is no other topic", () => {
    expect(surpriseCandidates(pages[0], [pages[0], pages[1]])).toEqual([]);
  });
});

describe("closeBy", () => {
  it("lists same-topic pages, the ones sharing most tags first", () => {
    expect(closeBy(pages[0], pages).map((p) => p.slug)).toEqual(["b"]);
  });
});

describe("readNext", () => {
  it("says why each page is there", () => {
    const results = [
      { slug: "a", linked: false, shared_tags: [] },
      { slug: "b", linked: true, shared_tags: ["perf"] },
      { slug: "c", linked: false, shared_tags: ["perf", "linux"] },
      { slug: "d", linked: false, shared_tags: [] },
    ] as never;
    const steps = readNext(results, "a", 5);
    expect(steps.map((s) => s.result.slug)).toEqual(["b", "c", "d"]);
    expect(steps.map((s) => s.reason)).toEqual(["The source links to it.", "Shares perf · linux (2 tags).", "Closest in topic."]);
  });
});
