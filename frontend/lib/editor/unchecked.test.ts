import { describe, expect, it } from "vitest";
import type { ClaimVerdict } from "./claimVerdicts";
import type { ExtractedClaim } from "./renderWasm";
import { uncheckedIn, type LookedAt } from "./unchecked";

const claim = (id: string, cited: string[] = []): ExtractedClaim => ({ id, kind: "number", text: `Claim ${id} is 40% faster.`, figures: ["40%"], cited, paragraph: 0, line: 1 });
const verdict = (id: string, found: ClaimVerdict["verdict"]): ClaimVerdict => ({ claim: id, verdict: found, reason: { why: "figure_on_page" }, excerpt: null, source: null, by: "rules" });

const looked = (over: Partial<LookedAt>): LookedAt => ({ claims: [], verdicts: {}, compared: new Set(), runnable: 0, tested: 0, sandbox: { available: true, reason: null }, ...over });
const ids = (over: Partial<LookedAt>) => uncheckedIn(looked(over)).map((gap) => gap.id);

describe("what the review before publishing has not looked at", () => {
  it("has nothing to say about a draft that claims nothing and runs nothing", () => {
    expect(ids({})).toEqual([]);
  });

  it("names the sources, the other posts and the code until each has been looked at", () => {
    const claims = [claim("a", ["https://example.com"]), claim("b")];
    expect(ids({ claims, runnable: 2, tested: 1 })).toEqual(["sources", "posts", "code"]);
    expect(ids({ claims, verdicts: { a: verdict("a", "supported") }, compared: new Set(["a", "b"]), runnable: 2, tested: 2 })).toEqual([]);
  });

  it("asks for the comparison again once the draft claims something new", () => {
    expect(ids({ claims: [claim("a"), claim("new")], compared: new Set(["a"]) })).toEqual(["posts"]);
  });

  it("does not let a page that could not be read pass for one that was checked", () => {
    const claims = [claim("a", ["https://example.com"])];
    expect(ids({ claims, verdicts: { a: verdict("a", "unverifiable") }, compared: new Set(["a"]) })).toEqual(["unreadable"]);
  });

  it("says why code cannot be run instead of offering to run it", () => {
    const [gap] = uncheckedIn(looked({ runnable: 1, sandbox: { available: false, reason: "No sandbox here" } }));
    expect(gap).toMatchObject({ id: "code", canRun: false, detail: "No sandbox here" });
  });
});
