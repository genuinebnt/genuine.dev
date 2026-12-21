import { describe, expect, it } from "vitest";
import type { SeriesRecord } from "./series";
import { completionSummary, endsFinishedSeries, heroTitle, matchesFilter, plannedLabel, plannedRows, railGroups, seriesAfter, seriesCardView, seriesReading, seriesTags } from "./seriesView";

function series(overrides: Partial<SeriesRecord> = {}): SeriesRecord {
  return {
    slug: "lock-free",
    name: "Lock-free data structures in Rust",
    description: "From a Michael–Scott queue to hazard pointers.",
    status: "in_progress",
    planned_parts: [],
    outcomes: [],
    completion: "",
    parts: [
      { slug: "queue", title: "A lock-free queue", summary: null, part: 1, label: null, reading_min: 18, status: "published", date: "2026-10-29", topic: "rust", tags: ["atomics", "lock-free"] },
      { slug: "reclaim", title: "Hazard pointers vs epochs", summary: null, part: 2, label: null, reading_min: 16, status: "published", date: "2026-10-30", topic: "rust", tags: ["lock-free"] },
      { slug: "ordering", title: "Memory ordering in practice", summary: null, part: 3, label: null, reading_min: 14, status: "published", date: "2026-10-31", topic: "rust", tags: ["memory-model", "atomics"] },
    ],
    ...overrides,
  };
}

describe("seriesReading", () => {
  it("points at the first unread part, even when a later one was finished", () => {
    const reading = seriesReading(series(), (slug) => ({ queue: 100, reclaim: 0, ordering: 95 })[slug] ?? 0);
    expect(reading.next?.part.slug).toBe("reclaim");
    expect(reading.readCount).toBe(2);
    expect(reading.stage).toBe("reading");
  });

  it("counts the minutes left across the whole series, crediting partial reads", () => {
    const reading = seriesReading(series(), (slug) => (slug === "queue" ? 50 : 0));
    expect(reading.minutesLeft).toBe(9 + 16 + 14);
    expect(reading.totalMinutes).toBe(48);
  });

  it("is finished once every published part is past the read threshold", () => {
    const reading = seriesReading(series(), () => 90);
    expect(reading.stage).toBe("finished");
    expect(reading.next).toBeNull();
    expect(reading.minutesLeft).toBe(0);
  });

  it("a series with no published parts is unstarted, never finished", () => {
    expect(seriesReading(series({ parts: [] }), () => 100).stage).toBe("unstarted");
  });
});

describe("heroTitle", () => {
  it("keeps a leading preposition with the closing word, as the board does", () => {
    expect(heroTitle("Lock-free data structures in Rust")).toEqual({ lead: "Lock-free data structures ", accent: "in Rust." });
  });

  it("accents only the last word otherwise, and keeps existing end punctuation", () => {
    expect(heroTitle("Distributed systems primer")).toEqual({ lead: "Distributed systems ", accent: "primer." });
    expect(heroTitle("Why Raft?")).toEqual({ lead: "Why ", accent: "Raft?" });
  });

  it("a one-word title is all accent", () => {
    expect(heroTitle("Rust")).toEqual({ lead: "", accent: "Rust." });
  });
});

describe("plannedLabel", () => {
  it("numbers planned parts after the published ones", () => {
    expect(plannedLabel(series({ planned_parts: ["A Treiber stack"] }))).toBe("PART 4 PLANNED");
    expect(plannedLabel(series({ planned_parts: ["a", "b"] }))).toBe("PARTS 4–5 PLANNED");
  });

  it("says PLANNED for a series with nothing published yet, and nothing for a finished plan", () => {
    expect(plannedLabel(series({ parts: [] }))).toBe("PLANNED");
    expect(plannedLabel(series())).toBeNull();
  });
});

describe("railGroups and matchesFilter", () => {
  it("groups in progress before complete and drops empty groups", () => {
    const groups = railGroups([series({ slug: "a", status: "complete" }), series({ slug: "b" })]);
    expect(groups.map((g) => [g.label, g.series.map((s) => s.slug)])).toEqual([
      ["In progress", ["b"]],
      ["Complete", ["a"]],
    ]);
    expect(railGroups([series({ status: "complete" })]).map((g) => g.label)).toEqual(["Complete"]);
  });

  it("filters on part and planned titles, not just the name", () => {
    expect(matchesFilter(series(), "  HAZARD ")).toBe(true);
    expect(matchesFilter(series({ planned_parts: ["A Treiber stack"] }), "treiber")).toBe(true);
    expect(matchesFilter(series(), "kubernetes")).toBe(false);
  });
});

describe("completion card", () => {
  it("sums the length in words and adds the author's sentence", () => {
    const done = series({ completion: "You can now build a queue." });
    expect(completionSummary(done)).toBe("48 minutes across three parts. You can now build a queue.");
  });

  it("leaves the sentence out when the author wrote none, and says one part", () => {
    expect(completionSummary(series({ parts: series().parts.slice(0, 1) }))).toBe("18 minutes in one part.");
  });

  it("lists each part's tags once, in reading order", () => {
    expect(seriesTags(series())).toEqual(["atomics", "lock-free", "memory-model"]);
  });

  it("suggests the next unfinished series after this one, wrapping round", () => {
    const list = [series({ slug: "a" }), series({ slug: "b" }), series({ slug: "c" }), series({ slug: "d", parts: [] })];
    const finished = (s: SeriesRecord) => s.slug === "a";
    expect(seriesAfter(list, "b", finished)?.slug).toBe("c");
    expect(seriesAfter(list, "c", finished)?.slug).toBe("b");
    expect(seriesAfter(list, "c", () => true)).toBeNull();
  });
});

describe("seriesCardView", () => {
  const percents = (values: Record<string, number>) => (slug: string) => values[slug] ?? 0;

  it("offers Start · part 1 before anything is read", () => {
    const card = seriesCardView(series(), percents({}));
    expect(card.steps).toEqual(["unread", "unread", "unread"]);
    expect(card.bar).toMatchObject({ tone: "go", text: "Start · part 1", percent: 0 });
    expect(card.bar.target?.slug).toBe("queue");
    expect(card.caption).toEqual(["3 parts", "48 min"]);
  });

  it("continues at the first unread part with how far into it the reader is", () => {
    const card = seriesCardView(series(), percents({ queue: 100, reclaim: 40 }));
    expect(card.steps).toEqual(["read", "current", "unread"]);
    expect(card.bar).toMatchObject({ tone: "go", text: "Continue · part 2 · 40%", percent: 40 });
    expect(card.bar.target?.slug).toBe("reclaim");
    expect(card.caption).toEqual(["1 of 3 read", "24 min left"]);
  });

  it("leaves the percent out when the next part was never opened", () => {
    const card = seriesCardView(series(), percents({ queue: 100 }));
    expect(card.bar.text).toBe("Continue · part 2");
  });

  it("says caught up, not finished, while parts are still planned", () => {
    const card = seriesCardView(series({ planned_parts: ["ARC", "LFU"] }), percents({ queue: 100, reclaim: 100, ordering: 100 }));
    expect(card.steps).toEqual(["read", "read", "read", "planned", "planned"]);
    expect(card.bar).toMatchObject({ tone: "ok", text: "Caught up · 3 of 3 out", target: null });
    expect(card.caption).toEqual(["2 parts coming", "48 min"]);
  });

  it("says finished once a complete series is read", () => {
    const card = seriesCardView(series({ status: "complete" }), percents({ queue: 100, reclaim: 100, ordering: 100 }));
    expect(card.bar.text).toBe("Finished · 3 of 3");
    expect(card.caption).toEqual(["3 parts", "48 min"]);
  });

  it("waits for part 1 when nothing is out", () => {
    const card = seriesCardView(series({ parts: [], planned_parts: ["Lexer"] }), percents({}));
    expect(card.steps).toEqual(["planned"]);
    expect(card.bar).toMatchObject({ tone: "wait", text: "Part 1 coming", target: null });
  });
});

describe("plannedRows", () => {
  it("lists the next planned part and folds the rest", () => {
    const rows = plannedRows(series({ planned_parts: ["ARC", "LFU", "CLOCK"] }));
    expect(rows.next).toEqual({ number: 4, title: "ARC" });
    expect(rows.folded).toEqual({ count: 2, titles: ["LFU", "CLOCK"] });
  });

  it("has nothing to fold for one planned part, nor any when none is planned", () => {
    expect(plannedRows(series({ planned_parts: ["ARC"] })).folded).toBeNull();
    expect(plannedRows(series())).toEqual({ next: null, folded: null });
  });
});

describe("endsFinishedSeries", () => {
  it("is true on the last part once every part is read", () => {
    expect(endsFinishedSeries(series(), "ordering", () => 100)).toBe(true);
  });

  it("is false on the last part while an earlier part is unread, so the post still says it is finished", () => {
    expect(endsFinishedSeries(series(), "ordering", (slug) => (slug === "queue" ? 0 : 100))).toBe(false);
  });

  it("is false on an earlier part even when the whole series is read", () => {
    expect(endsFinishedSeries(series(), "queue", () => 100)).toBe(false);
  });
});
