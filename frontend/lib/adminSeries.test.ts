import { describe, expect, it } from "vitest";
import type { AdminItem } from "./admin/types";
import { blankOutcome, groupSeries, nextStep, outcomeProblem, placeBefore, shift, withParts } from "./adminSeries";
import type { SeriesRecord } from "./series";

type Row = Pick<AdminItem, "slug" | "title" | "kind" | "series">;

function row(slug: string, over: Partial<Row> = {}): Row {
  return { slug, title: slug.toUpperCase(), kind: "post", series: null, ...over };
}

function record(slug: string, parts: [string, number][]): SeriesRecord {
  return {
    slug,
    name: slug,
    description: "",
    status: "in_progress",
    planned_parts: [],
    outcomes: [],
    completion: "",
    parts: parts.map(([part, n]) => ({
      slug: part,
      title: part,
      summary: null,
      part: n,
      label: null,
      reading_min: 1,
      status: "draft",
      date: null,
      topic: null,
      tags: [],
    })),
  };
}

const inSeries = (slug: string, part: number) => ({ slug, name: slug, part, label: null });

describe("groupSeries", () => {
  it("orders each series' parts by part number and skips parts it has no row for", () => {
    const rows = [row("b", { series: inSeries("raft", 2) }), row("a", { series: inSeries("raft", 1) })];
    const { groups } = groupSeries([record("raft", [["b", 2], ["gone", 3], ["a", 1]])], rows);
    expect(groups[0].parts.map((p) => p.slug)).toEqual(["a", "b"]);
  });

  it("lists posts in no series as loose, but never other kinds", () => {
    const { loose } = groupSeries([], [row("z"), row("a"), row("about", { kind: "page" })]);
    expect(loose.map((p) => p.slug)).toEqual(["a", "z"]);
  });
});

describe("placeBefore", () => {
  it("moves a part ahead of the target", () => {
    expect(placeBefore(["a", "b", "c"], "c", "a")).toEqual(["c", "a", "b"]);
  });

  it("adds a post from outside the series", () => {
    expect(placeBefore(["a", "b"], "x", "b")).toEqual(["a", "x", "b"]);
  });

  it("appends when there is no target", () => {
    expect(placeBefore(["a", "b"], "a", null)).toEqual(["b", "a"]);
  });
});

describe("shift", () => {
  it("swaps with the neighbour", () => {
    expect(shift(["a", "b", "c"], "b", 1)).toEqual(["a", "c", "b"]);
  });

  it("leaves the order alone at the ends", () => {
    const order = ["a", "b"];
    expect(shift(order, "a", -1)).toBe(order);
    expect(shift(order, "b", 1)).toBe(order);
  });
});

describe("outcome cards", () => {
  it("alternates boxes and arrows as steps are added", () => {
    expect(nextStep([{ kind: "box", text: "A", tone: "plain" }]).kind).toBe("arrow");
    expect(nextStep([{ kind: "arrow", glyph: "→" }]).kind).toBe("box");
  });

  it("refuses a card with an unnamed box", () => {
    const card = { ...blankOutcome(1), label: "Elect", text: "Elect a leader." };
    expect(outcomeProblem(card)).toBe("Name every box.");
    card.diagram = [{ kind: "box", text: "leader", tone: "violet" }];
    expect(outcomeProblem(card)).toBeNull();
  });
});

describe("withParts", () => {
  it("numbers the parts again in the new order", () => {
    const [moved] = withParts([record("s", [["a", 1], ["b", 2], ["c", 3]])], "s", ["c", "a", "b"]);
    expect(moved.parts.map((p) => [p.slug, p.part])).toEqual([["c", 1], ["a", 2], ["b", 3]]);
  });

  it("takes a post out of the series it came from when it joins another", () => {
    const [from, to] = withParts([record("from", [["a", 1], ["b", 2], ["c", 3]]), record("to", [["x", 1]])], "to", ["x", "b"]);
    expect(from.parts.map((p) => [p.slug, p.part])).toEqual([["a", 1], ["c", 2]]);
    expect(to.parts.map((p) => p.slug)).toEqual(["x", "b"]);
  });
});
