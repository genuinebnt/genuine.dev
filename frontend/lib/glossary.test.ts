import { describe, expect, it } from "vitest";
import { glossaryLetters, splitByTerms, termMatcher, type GlossaryTerm } from "./glossary";

const term = (name: string): GlossaryTerm => ({ id: name, term: name, definition: "d", used_in: 0 });

describe("glossaryLetters", () => {
  it("groups by initial A to Z and puts non-letters last", () => {
    const letters = glossaryLetters([term("queue"), term("ABA problem"), term("2PC"), term("atomic")]);
    expect(letters.map((l) => [l.letter, l.terms.map((t) => t.term)])).toEqual([
      ["A", ["ABA problem", "atomic"]],
      ["Q", ["queue"]],
      ["#", ["2PC"]],
    ]);
  });
});

describe("termMatcher and splitByTerms", () => {
  const matcher = termMatcher([term("memory"), term("memory order"), term("C++")])!;

  it("prefers the longest term and keeps the reader's casing", () => {
    const parts = splitByTerms("A Memory Order matters", matcher, new Set());
    expect(parts).toEqual([{ text: "A " }, { text: "Memory Order", term: "memory order" }, { text: " matters" }]);
  });

  it("ignores a term inside a longer word and marks a term only once", () => {
    const seen = new Set<string>();
    const parts = splitByTerms("memoryless memory, memory", matcher, seen);
    expect(parts.filter((p) => p.term).map((p) => p.text)).toEqual(["memory"]);
    expect(splitByTerms("more memory", matcher, seen)).toEqual([{ text: "more memory" }]);
  });

  it("matches a term that ends in punctuation", () => {
    expect(splitByTerms("Rust beats C++.", matcher, new Set()).some((p) => p.term === "c++")).toBe(true);
  });

  it("finds nothing when there are no terms", () => {
    expect(termMatcher([])).toBeNull();
  });
});
