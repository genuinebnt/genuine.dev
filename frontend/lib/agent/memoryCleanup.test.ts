import { describe, expect, it } from "vitest";
import type { MemoryItem } from "./memory";
import { conflictCount, conflictSentence, forgetLabel, forgetSentence, redundantNotes, suggestionCount, suggestSentence, type Conflicts, type MemoryReview } from "./memoryCleanup";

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
  origin: null,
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

describe("the assistant's checks of the notes", () => {
  const found = (over: Partial<Conflicts>): Conflicts => ({ contradictions: [], superseded: [], in_style_sheet: [], weighed: 3, against_sheet: 0, judged: true, ...over });

  it("counts a note named by two findings once", () => {
    const both = found({
      contradictions: [{ older: note("a"), newer: note("b"), older_quote: "x", newer_quote: "y" }],
      superseded: [{ memory: note("a"), by: note("p"), quote: "z" }],
    });
    expect(conflictCount(both)).toBe(2);
  });

  it("says what the check did, including when it could not run", () => {
    expect(conflictSentence({ available: false })).toMatch(/off or has no model/);
    expect(conflictSentence({ available: true, found: found({ weighed: 0 }) })).toMatch(/No two notes/);
    expect(conflictSentence({ available: true, found: found({}) })).toBe("Compared 3 pairs: all consistent.");
    const sheet = found({ weighed: 0, against_sheet: 1, in_style_sheet: [{ memory: note("a"), quote: "short intros" }] });
    expect(conflictSentence({ available: true, found: sheet })).toBe("Held 1 note against your style sheet: 1 note to look at.");
  });

  it("says what a suggestion run did", () => {
    expect(suggestSentence({ available: true, read: 0, proposed: [] })).toMatch(/Nothing new/);
    expect(suggestSentence({ available: true, failed: true })).toMatch(/didn’t answer/);
    expect(suggestSentence({ available: true, read: 4, proposed: [note("a")] })).toBe("Read 4 messages: 1 note is waiting under Proposed.");
    expect(suggestSentence({ available: true, read: 1, proposed: [] }, "posts")).toBe("Read 1 post: nothing worth keeping.");
    expect(suggestSentence({ available: true, read: 0, proposed: [] }, "posts")).toMatch(/No published post is new/);
  });
});
