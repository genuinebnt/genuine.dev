import { describe, expect, it } from "vitest";
import type { AdminItem } from "./admin/types";
import { UNASSIGNED, buildSeriesContainers, moveWithinOrAcross } from "./adminSeries";

function row(overrides: Partial<AdminItem> = {}): AdminItem {
  return {
    slug: overrides.slug ?? "hello-world",
    title: overrides.title ?? "Hello World",
    kind: overrides.kind ?? "post",
    status: overrides.status ?? "draft",
    published_at: null,
    scheduled_at: null,
    updated_at: "2026-11-01T00:00:00Z",
    reading_min: 1,
    series: overrides.series ?? null,
    metadata: {},
    ...overrides,
  };
}

describe("buildSeriesContainers", () => {
  it("groups posts by series slug, sorted ascending by part", () => {
    const rows = [
      row({ slug: "b", title: "B", series: { slug: "rust", name: "Rust", part: 2, label: null } }),
      row({ slug: "a", title: "A", series: { slug: "rust", name: "Rust", part: 1, label: null } }),
    ];
    const containers = buildSeriesContainers(rows);
    expect(containers.get("rust")?.map((p) => p.slug)).toEqual(["a", "b"]);
  });

  it("puts posts in no series under UNASSIGNED", () => {
    const rows = [row({ slug: "standalone" })];
    const containers = buildSeriesContainers(rows);
    expect(containers.get(UNASSIGNED)?.map((p) => p.slug)).toEqual(["standalone"]);
  });

  it("excludes non-post kinds entirely", () => {
    const rows = [row({ slug: "proj", kind: "page" })];
    const containers = buildSeriesContainers(rows);
    expect(containers.get(UNASSIGNED)).toEqual([]);
    expect(containers.has("proj")).toBe(false);
  });

  it("always includes an UNASSIGNED entry even when empty", () => {
    const rows = [row({ slug: "a", series: { slug: "rust", name: "Rust", part: 1, label: null } })];
    const containers = buildSeriesContainers(rows);
    expect(containers.get(UNASSIGNED)).toEqual([]);
  });
});

function containers(spec: Record<string, string[]>): Map<string, import("./adminSeries").SeriesPart[]> {
  const map = new Map<string, import("./adminSeries").SeriesPart[]>();
  for (const [id, slugs] of Object.entries(spec)) {
    map.set(
      id,
      slugs.map((slug, i) => ({ slug, title: slug, part: id === UNASSIGNED ? 0 : i + 1, status: "draft" })),
    );
  }
  return map;
}

describe("moveWithinOrAcross", () => {
  it("reorders within the same series and renumbers contiguously", () => {
    const before = containers({ Rust: ["a", "b", "c"] });
    const after = moveWithinOrAcross(before, "c", "Rust", "Rust", 0);
    expect(after.get("Rust")?.map((p) => [p.slug, p.part])).toEqual([
      ["c", 1],
      ["a", 2],
      ["b", 3],
    ]);
  });

  it("inserts a standalone post into an existing series at a middle position, shifting the rest", () => {
    const before = containers({ [UNASSIGNED]: ["x"], Rust: ["a", "b"] });
    const after = moveWithinOrAcross(before, "x", UNASSIGNED, "Rust", 1);
    expect(after.get("Rust")?.map((p) => [p.slug, p.part])).toEqual([
      ["a", 1],
      ["x", 2],
      ["b", 3],
    ]);
    expect(after.get(UNASSIGNED)).toEqual([]);
  });

  it("moves a post from one series to another, compacting the source gap", () => {
    const before = containers({ Rust: ["a", "b", "c"], Parsers: ["d"] });
    const after = moveWithinOrAcross(before, "b", "Rust", "Parsers", 1);
    expect(after.get("Rust")?.map((p) => [p.slug, p.part])).toEqual([
      ["a", 1],
      ["c", 2],
    ]);
    expect(after.get("Parsers")?.map((p) => [p.slug, p.part])).toEqual([
      ["d", 1],
      ["b", 2],
    ]);
  });

  it("removes a post from a series into unassigned, keeping unassigned parts at 0", () => {
    const before = containers({ Rust: ["a", "b"] });
    const after = moveWithinOrAcross(before, "a", "Rust", UNASSIGNED, 0);
    expect(after.get("Rust")?.map((p) => [p.slug, p.part])).toEqual([["b", 1]]);
    expect(after.get(UNASSIGNED)?.map((p) => [p.slug, p.part])).toEqual([["a", 0]]);
  });

  it("handles a single-item series losing its only member", () => {
    const before = containers({ Rust: ["a"] });
    const after = moveWithinOrAcross(before, "a", "Rust", UNASSIGNED, 0);
    expect(after.get("Rust")).toEqual([]);
  });

  it("is a no-op when dropped at the same position", () => {
    const before = containers({ Rust: ["a", "b"] });
    const after = moveWithinOrAcross(before, "a", "Rust", "Rust", 0);
    expect(after).toBe(before);
  });

  it("returns the input unchanged if the active slug isn't found", () => {
    const before = containers({ Rust: ["a", "b"] });
    const after = moveWithinOrAcross(before, "ghost", "Rust", "Rust", 0);
    expect(after).toBe(before);
  });
});
