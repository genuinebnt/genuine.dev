import { describe, expect, it } from "vitest";
import { groupByDay, type ChangelogItem } from "./changelog";

const item = (id: string, date: string): ChangelogItem => ({ id, date, note: "", title: "", path: "", topic: "" });

describe("groupByDay", () => {
  it("puts notes of one day together and keeps newest-first order", () => {
    const days = groupByDay([item("a", "2026-10-31"), item("b", "2026-10-31"), item("c", "2026-10-30")]);
    expect(days.map((d) => [d.date, d.items.map((i) => i.id)])).toEqual([
      ["2026-10-31", ["a", "b"]],
      ["2026-10-30", ["c"]],
    ]);
  });
});
