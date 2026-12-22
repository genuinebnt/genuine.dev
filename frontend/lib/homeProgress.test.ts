import { describe, expect, it } from "vitest";
import { continueItems, seriesStage, trackStops } from "./homeProgress";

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

describe("trackStops", () => {
  const parts = [{ slug: "a" }, { slug: "b" }, { slug: "c" }, { slug: "d" }];
  const percents: Record<string, number> = { a: 95, b: 40, d: 100 };
  const stops = trackStops(parts, (slug) => percents[slug] ?? null, "b");

  it("fills each stop by what was actually read, never assuming earlier parts", () => {
    expect(stops.map((s) => s.filled)).toEqual([100, 40, 0, 100]);
    expect(stops.map((s) => s.read)).toEqual([true, false, false, true]);
  });

  it("marks only the part to resume", () => {
    expect(stops.filter((s) => s.here).map((s) => s.slug)).toEqual(["b"]);
  });
});
