import { describe, expect, it } from "vitest";
import { phoneRowFacts, weekSummary, type LibraryRow } from "./library";

const row = (over: Partial<LibraryRow>): LibraryRow => ({
  slug: "a",
  title: "A",
  kind: "post",
  status: "published",
  published_at: null,
  scheduled_at: null,
  updated_at: "2026-12-18T10:00:00Z",
  reading_min: 5,
  series: null,
  metadata: {},
  views: 0,
  views30d: 0,
  readToEnd: null,
  ...over,
});

// Sunday 20 Dec 2026, local noon: the week is Mon 14 to Sun 20.
const sunday = new Date(2026, 11, 20, 12, 0, 0);

describe("weekSummary", () => {
  it("counts posts published since Monday and adds up their reads", () => {
    const rows = [
      row({ slug: "new1", published_at: new Date(2026, 11, 14, 9).toISOString(), views: 1200 }),
      row({ slug: "new2", published_at: new Date(2026, 11, 19, 9).toISOString(), views: 700 }),
      row({ slug: "last-week", published_at: new Date(2026, 11, 13, 23).toISOString(), views: 5000 }),
    ];
    const summary = weekSummary(rows, sunday);
    expect(summary.range).toBe("Dec 14–20");
    expect(summary.published).toEqual({ count: 2, reads: 1900 });
  });

  it("names the draft touched last", () => {
    const rows = [
      row({ slug: "old", title: "Old", status: "draft", updated_at: "2026-12-01T00:00:00Z" }),
      row({ slug: "fresh", title: "Fresh", status: "draft", updated_at: "2026-12-19T00:00:00Z" }),
    ];
    expect(weekSummary(rows, sunday).drafts).toEqual({ count: 2, latestTitle: "Fresh" });
  });
});

describe("phoneRowFacts", () => {
  it("shows a live post's reads and how far readers get", () => {
    const facts = phoneRowFacts(row({ views: 1900, readToEnd: 41 }), new Map(), sunday);
    expect(facts).toMatchObject({ label: "live", figure: "1.9k", detail: "41% read to end" });
  });
});
