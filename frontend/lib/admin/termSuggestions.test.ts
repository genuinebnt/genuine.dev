import { describe, expect, it } from "vitest";
import { termSuggestionsOf } from "./termSuggestions";

describe("termSuggestionsOf", () => {
  it("keeps only glossary proposals, oldest first", () => {
    const found = termSuggestionsOf([
      { id: "new", kind: "glossary_term", slug: "wal", payload: { term: "fsync", definition: "d", quote: "q", replaces: null, page: "WAL" } },
      { id: "edit", kind: "replace_text", slug: "wal", payload: { quote: "a", replacement: "b" } },
      { id: "old", kind: "glossary_term", slug: "wal", payload: { term: "WAL", definition: "d", quote: "q", replaces: "WAL", page: "WAL" } },
    ]);
    expect(found.map((one) => one.id)).toEqual(["old", "new"]);
    expect(found[0].replaces).toBe("WAL");
    expect(found[1].replaces).toBeNull();
  });
});
