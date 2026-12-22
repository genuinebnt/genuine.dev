import { describe, expect, it } from "vitest";
import { discoverHref, distanceBins, scoreBins, neighbourRing, parseDiscoverParams, timingShares, topicRegions } from "./discover";
import type { MapPoint } from "./api";

const point = (slug: string, topic: string, x: number, y: number): MapPoint => ({
  slug,
  title: slug,
  href: `/writing/${slug}`,
  kind: "post",
  topic,
  x,
  y,
});

describe("parseDiscoverParams", () => {
  it("falls back to defaults for anything it doesn't offer", () => {
    expect(parseDiscoverParams({ mode: "graph", k: "7", turn: "-2" })).toEqual({
      mode: "passages",
      k: 5,
      from: undefined,
      question: undefined,
      turn: 0,
    });
  });

  it("treats a blank question as no question", () => {
    expect(parseDiscoverParams({ q: "   ", from: "raft" }).question).toBeUndefined();
  });
});

describe("discoverHref", () => {
  const state = parseDiscoverParams({ from: "raft", mode: "surprise", k: "8", turn: "3" });

  it("round-trips through the parser", () => {
    const changed = { ...state, turn: 4 };
    const href = discoverHref(state, { turn: 4 });
    const params = Object.fromEntries(new URL(href, "https://x").searchParams);
    expect(parseDiscoverParams(params)).toEqual(changed);
  });

  it("starts the surprise over on any other change", () => {
    expect(discoverHref(state, { k: 3 })).toBe("/discover?from=raft&mode=surprise&k=3");
  });

  it("lets a question replace the page in the URL", () => {
    expect(discoverHref(state, { question: "why retry", mode: "passages" })).toBe(
      "/discover?q=why+retry&k=8",
    );
  });
});

describe("distanceBins", () => {
  it("marks only the bins the returned results fall in", () => {
    const bins = distanceBins([0.1, 0.12, 0.5, 0.9], [0.1, 0.12], 4);
    expect(bins.map((bin) => bin.returned)).toEqual([true, false, false, false]);
    expect(bins.map((bin) => bin.height)).toEqual([1, 0, 0.5, 0.5]);
  });

  it("keeps the furthest page inside the last bin", () => {
    expect(distanceBins([0, 1], [1], 3).at(-1)?.returned).toBe(true);
  });
});

describe("scoreBins", () => {
  it("puts the best-scoring pages on the left and marks only those returned", () => {
    const bins = scoreBins([0, 0, 0, 2, 4], 1, 2);
    expect(bins.map((bin) => bin.returned)).toEqual([true, false]);
    expect(bins.map((bin) => bin.height)).toEqual([0.25, 1]);
  });
});

describe("timingShares", () => {
  it("measures both bars against the slower search, whichever that is", () => {
    expect(timingShares(3000, 40000)).toEqual({ approximate: 0.075, exact: 1 });
    expect(timingShares(4000, 3200)).toEqual({ approximate: 1, exact: 0.8 });
  });

  it("keeps a bar visible for a time too small to draw", () => {
    expect(timingShares(1, 100000).approximate).toBe(0.02);
    expect(timingShares(0, 0)).toEqual({ approximate: 0.02, exact: 0.02 });
  });
});

describe("topicRegions", () => {
  it("centres each topic on its pages and floors a lone page's spread", () => {
    const regions = topicRegions([point("a", "rust", 0.2, 0.2), point("b", "rust", 0.4, 0.2), point("c", "ctf", 0.9, 0.9)]);
    expect(regions.map((r) => r.topic)).toEqual(["ctf", "rust"]);
    expect(regions[1].x).toBeCloseTo(0.3);
    expect(regions[1].y).toBeCloseTo(0.2);
    expect(regions[0].rx).toBeGreaterThan(0);
  });
});

describe("neighbourRing", () => {
  it("reaches the furthest neighbour on each axis", () => {
    const ring = neighbourRing(point("s", "rust", 0.5, 0.5), [point("n", "rust", 0.7, 0.45)]);
    expect(ring.rx).toBeCloseTo(0.23);
    expect(ring.ry).toBeCloseTo(0.08);
  });
});
