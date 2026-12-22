import { describe, expect, it } from "vitest";
import { continueItems, seriesStage, seriesStep, trackStops } from "./homeProgress";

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

describe("seriesStep", () => {
  const series = { status: "in_progress" as const, planned_parts: [] as string[], parts: [{ slug: "a", reading_min: 5 }, { slug: "b", reading_min: 5 }] };
  const read = (percents: Record<string, number>) => seriesStep(series, seriesStage(series, (slug) => percents[slug] ?? null));

  it("starts a series nobody has opened", () => {
    expect(read({})).toEqual({ kind: "open", index: 0, verb: "Start" });
  });

  it("continues at the first unread part", () => {
    expect(read({ a: 100 })).toEqual({ kind: "open", index: 1, verb: "Continue" });
  });

  it("offers to read a finished series again, or to follow it while more is planned", () => {
    expect(read({ a: 100, b: 100 })).toEqual({ kind: "open", index: 0, verb: "Read again" });
    const more = { ...series, planned_parts: ["c"] };
    expect(seriesStep(more, seriesStage(more, () => 100))).toEqual({ kind: "follow" });
  });

  it("follows a series with no part out, and offers nothing on an empty finished one", () => {
    const empty = { ...series, parts: [], planned_parts: ["a"] };
    expect(seriesStep(empty, seriesStage(empty, () => null))).toEqual({ kind: "follow" });
    const over = { ...empty, status: "complete" as const, planned_parts: [] };
    expect(seriesStep(over, seriesStage(over, () => null))).toBeNull();
  });
});
