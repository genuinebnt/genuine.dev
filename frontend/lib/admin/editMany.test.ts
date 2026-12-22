import { describe, expect, it } from "vitest";
import type { SeriesRecord } from "../series";
import { joining, joinsAs, foundInWords, leftAlone, moved, tagCounts, tagsSummary, ticked, tickedInWords, touches } from "./editMany";
import type { AdminItem } from "./types";

const item = (slug: string, over: Partial<AdminItem> = {}): AdminItem => ({
  slug,
  title: slug,
  kind: "post",
  status: "draft",
  published_at: null,
  scheduled_at: null,
  updated_at: "2026-12-01T00:00:00Z",
  reading_min: 1,
  series: null,
  metadata: {},
  ...over,
});
const series = (slug: string, parts: string[]) => ({ slug, name: slug, parts: parts.map((part, index) => ({ slug: part, part: index + 1, label: null })) }) as unknown as SeriesRecord;

describe("editing many documents", () => {
  const items = [
    item("a", { metadata: { topic: "systems", tags: ["Storage"] } }),
    item("b", { metadata: { tags: ["storage", "draft-idea"], notify: false } }),
    item("c", { status: "published", published_at: "2026-11-01T00:00:00Z" }),
  ];

  it("counts only the documents a change would touch", () => {
    expect(touches(items, { topic: "systems" })).toBe(2);
    expect(touches(items, { email: false })).toBe(1);
    expect(touches(items, { email: true })).toBe(1);
    expect(tagCounts(items)).toEqual([{ tag: "storage", on: 2 }, { tag: "draft-idea", on: 1 }]);
    expect(tagsSummary(items, ["rust"], [])).toBe("Adds 1 tag to 3");
    expect(tagsSummary(items, [], ["storage"])).toBe("Removes 1 tag from 2");
    expect(tagsSummary(items, ["rust"], ["storage"])).toBe("Changes 3 of 3");
  });

  it("adds posts to a series in publishing order, drafts last, leaving out its own parts", () => {
    const posts = [item("draft"), item("late", { published_at: "2026-12-02T00:00:00Z" }), item("in"), item("early", { published_at: "2026-10-02T00:00:00Z" }), item("wiki", { kind: "wiki" })];
    const target = series("parser", ["in", "two", "three"]);
    expect(joining(posts, target).map((one) => one.slug)).toEqual(["early", "late", "draft"]);
    expect(joinsAs(target, 3)).toBe("Added at the end, as parts 4 to 6, in the order they were published.");
    expect(joinsAs(target, 1)).toBe("Added at the end, as part 4.");
  });

  it("says what is ticked and how much of it readers see", () => {
    const hit = { part: "text" as const, before: "", found: "web socket", after: "" };
    const found = {
      more: false,
      documents: [
        { slug: "logs", title: "Logs", kind: "post", status: "published" as const, version: "1", hits: [hit, hit, hit] },
        { slug: "proxy", title: "Proxy", kind: "post", status: "draft" as const, version: "1", hits: [hit] },
      ],
    };
    expect(foundInWords(found)).toBe("4 hits in 2 documents");
    expect(tickedInWords(found, new Set(["logs:2"]))).toBe("3 of 4 ticked, in 2 documents. One is live, so readers see it at once.");
    expect(tickedInWords(found, new Set(["logs:0", "logs:1", "logs:2"]))).toBe("1 of 4 ticked, in 1 document.");
    expect(ticked(found, new Set(["logs:1", "proxy:0"])).map(({ slug, picked }) => [slug, picked])).toEqual([["logs", [0, 2]]]);
    expect(tickedInWords(found, new Set(["logs:0", "logs:1", "logs:2", "proxy:0"]))).toBe("Nothing is ticked.");
  });

  it("leaves a place that already reads like the replacement out of it", () => {
    const hits = ["Github", "GitHub", "github"].map((found) => ({ part: "text" as const, before: "", found, after: "" }));
    const found = { more: false, documents: [{ slug: "ci", title: "CI", kind: "post", status: "draft" as const, version: "1", hits }] };
    expect([...leftAlone(found, new Set(["ci:0"]), "GitHub")]).toEqual(["ci:0", "ci:1"]);
  });

  it("knows every place that moved, in the series posts left too", () => {
    const before = [series("one", ["a", "b"]), series("two", ["x"])];
    const after = [series("one", ["b"]), series("two", ["x", "a", "new"])];
    const place = (document: string, at: string | null, part: number | null) => ({ document, series: at, part, label: null });
    expect(moved(before, after)).toEqual({
      was: [place("a", "one", 1), place("b", "one", 2), place("new", null, null)],
      now: [place("a", "two", 2), place("b", "one", 1), place("new", "two", 3)],
    });
  });
});
