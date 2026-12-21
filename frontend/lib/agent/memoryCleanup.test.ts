import { describe, expect, it } from "vitest";
import type { MemoryItem } from "./memory";
import { redundantNotes, suggestionCount, type MemoryReview } from "./memoryCleanup";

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
});
