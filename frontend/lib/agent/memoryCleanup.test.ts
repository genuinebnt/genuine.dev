import { describe, expect, it } from "vitest";
import type { MemoryItem } from "./memory";
import { forgetLabel, forgetSentence, redundantNotes, suggestionCount, type MemoryReview } from "./memoryCleanup";

const note = (id: string): MemoryItem => ({
  id,
  body: id,
  scope: "global",
  scope_ref: null,
  state: "approved",
  always: false,
  uses: 0,
  last_used_at: null,
  trashed_at: null,
  created_at: "2026-12-01T00:00:00Z",
});

describe("memory clean-up", () => {
  const review: MemoryReview = {
    duplicates: [{ keep: note("a"), redundant: [note("b"), note("c")] }],
    unused: [note("c"), note("d")],
  };

  it("merging trashes only the duplicates that are not kept", () => {
    expect(redundantNotes(review).map((n) => n.id)).toEqual(["b", "c"]);
  });

  it("counts a note that is both redundant and unused once", () => {
    expect(suggestionCount(review)).toBe(3);
  });

  it("is empty when nothing was found", () => {
    expect(suggestionCount({ duplicates: [], unused: [] })).toBe(0);
  });

  it("names the scope and its count on the Forget button", () => {
    expect(forgetLabel({ scope: "document", reference: "wal", count: 2 })).toBe("Post “wal” · 2");
    expect(forgetLabel({ scope: "global", reference: null, count: 1 })).toBe("Everyday notes · 1");
  });

  it("says what goes and what stays before clearing", () => {
    expect(forgetSentence(2, 5, "post “wal”")).toContain("The other 3 notes stay.");
    expect(forgetSentence(1, 1, "everything")).not.toContain("stay");
  });
});
