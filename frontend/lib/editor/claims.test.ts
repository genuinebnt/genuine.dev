import { describe, expect, it } from "vitest";
import { blockOfClaim, claimsInBlock, isUnsourced, unsourcedNote } from "./claims";
import type { ExtractedClaim } from "./renderWasm";
import { p, testDoc, text } from "./testing";

const claim = (over: Partial<ExtractedClaim>): ExtractedClaim => ({
  id: "c1",
  kind: "number",
  text: "The queue handled 40% more writes under load.",
  figures: ["40%"],
  cited: [],
  paragraph: 0,
  line: 1,
  ...over,
});

describe("claimsInBlock", () => {
  it("returns the claims whose sentence is in the block, whatever the spacing", () => {
    const claims = [claim({}), claim({ text: "It is 2x faster than the mutex version." })];
    expect(claimsInBlock("Intro.  The queue handled 40%\nmore writes under load. More.", claims)).toEqual([claims[0]]);
  });
});

describe("isUnsourced", () => {
  it("is true only for a claim that cites nothing", () => {
    expect(isUnsourced(claim({}))).toBe(true);
    expect(isUnsourced(claim({ cited: ["https://example.com"] }))).toBe(false);
  });
});

describe("unsourcedNote", () => {
  it("names the kind of claim and cuts a long sentence", () => {
    expect(unsourcedNote(claim({ kind: "study", text: "Studies show it." })).title).toBe("Claim about studies without a source");
    expect(unsourcedNote(claim({ kind: "quote" })).title).toBe("Quote without a source");
    const long = claim({ text: `${"word ".repeat(40)}end` });
    expect(unsourcedNote(long).detail.length).toBeLessThan(120);
  });
});

describe("blockOfClaim", () => {
  it("names the block a claim is in, by position and number", () => {
    const doc = testDoc([p(text("First block.")), p(text("The queue handled 40% more writes under load."))]);
    expect(blockOfClaim(doc, claim({}))?.block).toBe(2);
    expect(blockOfClaim(doc, claim({ text: "Not in the draft any more at all." }))).toBeNull();
  });
});
