import { describe, expect, it } from "vitest";
import { withFolded, without, withResult, type AiResult } from "./aiResults";

const kinds = (results: AiResult[]) => results.map((result) => [result.kind, result.folded]);

describe("the AI tab's results", () => {
  it("keeps earlier answers, folded, under the new one", () => {
    const results = withResult(withResult([], { kind: "review" }, 1), { kind: "claims" }, 2);
    expect(kinds(results)).toEqual([["claims", false], ["review", true]]);
  });

  it("starts a tool pressed again afresh instead of listing it twice", () => {
    const results = withResult(withResult(withResult([], { kind: "review" }, 1), { kind: "claims" }, 2), { kind: "review" }, 3);
    expect(results.map((result) => [result.kind, result.run])).toEqual([["review", 3], ["claims", 2]]);
  });

  it("keeps two readers' answers apart", () => {
    const results = withResult(withResult([], { kind: "reader", reader: "skimmer" }, 1), { kind: "reader", reader: "beginner" }, 2);
    expect(results).toHaveLength(2);
  });

  it("opens a second result without folding the first, and closes only what is named", () => {
    const results = withFolded(withResult(withResult([], { kind: "review" }, 1), { kind: "claims" }, 2), 1, false);
    expect(kinds(results)).toEqual([["claims", false], ["review", false]]);
    expect(kinds(without(results, new Set([2])))).toEqual([["review", false]]);
  });
});
