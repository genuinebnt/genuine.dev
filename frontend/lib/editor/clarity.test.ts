import { describe, expect, it } from "vitest";
import { clarityIssues, factsKept } from "./clarity";

describe("clarityIssues", () => {
  it("asks for an initialism to be spelled out once, but not one that is already defined", () => {
    const flagged = clarityIssues("CAS fails if another thread got there first.");
    expect(flagged.map((issue) => [issue.kind, issue.message])).toEqual([["acronym", "“CAS” is never spelled out; write it in full once"]]);
    expect(clarityIssues("Compare-and-swap (CAS) fails if another thread won. CAS retries.")).toEqual([]);
    expect(clarityIssues("The CAS (compare-and-swap) loop retries.")).toEqual([]);
  });

  it("leaves the initialisms every technical reader knows, and the author's own terms", () => {
    expect(clarityIssues("The API returns JSON over HTTP.")).toEqual([]);
    expect(clarityIssues("The ABA bug appears.", { knownTerms: ["ABA"] })).toEqual([]);
  });

  it("names the sentence a fix would rewrite", () => {
    const text = "First sentence. CAS is odd here. Third.";
    const [issue] = clarityIssues(text);
    expect(text.slice(issue.sentence.from, issue.sentence.to)).toBe("CAS is odd here.");
  });

  it("flags sentences over thirty words and passive chains from the style rules, and jargon", () => {
    const long = `${"word ".repeat(31).trim()}.`;
    expect(clarityIssues(long).map((issue) => issue.kind)).toEqual(["long-sentence"]);
    expect(clarityIssues("The key was chosen and the value was written.").map((issue) => issue.kind)).toEqual(["passive-chain"]);
    expect(clarityIssues("We leverage a robust cache.").map((issue) => issue.kind)).toEqual(["jargon", "jargon"]);
  });

  it("ignores a span that stands for code", () => {
    const text = "Call thing to leverage it.";
    expect(clarityIssues(text, { placeholders: [{ from: 5, to: 10 }] }).map((issue) => issue.message)).toEqual(["“leverage” is jargon; say what it does"]);
  });
});

describe("factsKept", () => {
  it("accepts a rewrite that keeps every number, code span and link address", () => {
    const original = "Use `load()` for the 16 spare bits ([docs](https://x.dev/a)) at 40% cost.";
    expect(factsKept(original, "At 40% cost, `load()` uses the 16 spare bits ([see](https://x.dev/a)).")).toEqual({ kept: true });
  });

  it("does not call a number lost when the rewrite only added a thousands comma", () => {
    expect(factsKept("It held 40000 entries.", "It held 40,000 entries.")).toEqual({ kept: true });
  });

  it("names what a rewrite dropped", () => {
    const check = factsKept("It took 16 bits and `load()` (3.5 ms).", "It was quick.");
    expect(check).toEqual({ kept: false, lost: ["`load()`", "16", "3.5"] });
  });

  it("counts what a wikilink points at, whatever its words", () => {
    expect(factsKept("See [[wal-basics|the log]].", "See the log.")).toEqual({ kept: false, lost: ["wal-basics"] });
    expect(factsKept("See [[wal-basics|the log]].", "The log: [[wal-basics]].")).toEqual({ kept: true });
  });

  it("does not count the full stop after a number", () => {
    expect(factsKept("There are 16.", "Sixteen... no: 16 exist.")).toEqual({ kept: true });
  });
});
