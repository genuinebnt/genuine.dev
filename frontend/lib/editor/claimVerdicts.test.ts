import { describe, expect, it } from "vitest";
import { needsNote, verdictLine, type ClaimVerdict } from "./claimVerdicts";

const base: ClaimVerdict = { claim: "c1", verdict: "supported", reason: { why: "figure_on_page" }, excerpt: "It handled 40 percent more writes.", source: "https://www.example.com/p", by: "rules" };

describe("verdictLine", () => {
  it("shows the page's own sentence with the host", () => {
    expect(verdictLine(base)).toBe("example.com says: “It handled 40 percent more writes.”");
  });

  it("says why a page could not be read, and names a post of your own", () => {
    const unreadable: ClaimVerdict = { ...base, verdict: "unverifiable", excerpt: null, reason: { why: "page_unreadable", detail: "the page needs a login" } };
    expect(verdictLine(unreadable)).toBe("example.com: the page needs a login");
    expect(verdictLine({ ...unreadable, source: "[[cache-post]]" })).toBe("your post: the page needs a login");
  });

  it("says a claim that cites nothing has nothing to read", () => {
    expect(verdictLine({ ...base, verdict: "unsupported", excerpt: null, source: null, reason: { why: "no_source" } })).toMatch(/cites nothing/);
  });
});

describe("needsNote", () => {
  it("is true when the page says otherwise or a cited page lacks the claim, and false for the rest", () => {
    expect(needsNote({ ...base, verdict: "contradicted", reason: { why: "figure_differs" } })).toBe(true);
    expect(needsNote({ ...base, verdict: "unsupported", excerpt: null, reason: { why: "not_on_page" } })).toBe(true);
    expect(needsNote({ ...base, verdict: "unsupported", excerpt: null, reason: { why: "no_source" } })).toBe(false);
    expect(needsNote({ ...base, verdict: "unverifiable", excerpt: null, reason: { why: "needs_reader" } })).toBe(false);
    expect(needsNote(base)).toBe(false);
  });
});
