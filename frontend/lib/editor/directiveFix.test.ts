import { describe, expect, it } from "vitest";
import { planDirectiveFix, repairInstruction, type DirectiveLinter } from "./directiveFix";
import type { DirectiveIssue } from "./renderWasm";

const issue = (over: Partial<DirectiveIssue> = {}): DirectiveIssue => ({ line: 1, severity: "error", title: "Unknown tone", detail: "Use warn, info or tip.", remedy: "mend", ...over });

/** A linter that reports `issues` for the original text, and for a mended text reports `after`. */
function linter(issues: DirectiveIssue[], mended: { markdown: string; mended: number; left: DirectiveIssue[] }): DirectiveLinter {
  return { render: () => ({ directives: issues }), mendDirectives: () => mended };
}

describe("planDirectiveFix", () => {
  it("says clean when the linter finds nothing", () => {
    expect(planDirectiveFix(":::callout\n:::", linter([], { markdown: "", mended: 0, left: [] }))).toEqual({ kind: "clean" });
  });

  it("ignores notes the rules cannot fix, which are advice and not problems", () => {
    expect(planDirectiveFix("x", linter([issue({ severity: "note", remedy: "yours" })], { markdown: "x", mended: 0, left: [] })).kind).toBe("clean");
  });

  it("treats a missing argument the rules can fill in as a problem even though it is a note", () => {
    const missing = issue({ severity: "note", title: "`:::callout` has no tone" });
    const plan = planDirectiveFix(":::callout\n:::", linter([missing], { markdown: ":::callout warn\n:::", mended: 1, left: [] }));
    expect(plan).toEqual({ kind: "mend", markdown: ":::callout warn\n:::", mended: 1 });
  });

  it("mends by rule when that settles every problem", () => {
    const plan = planDirectiveFix(":::callout wran\n:::", linter([issue()], { markdown: ":::callout warn\n:::", mended: 1, left: [] }));
    expect(plan).toEqual({ kind: "mend", markdown: ":::callout warn\n:::", mended: 1 });
  });

  it("hands what rules cannot settle to the assistant, with the mended text", () => {
    const hard = issue({ line: 3, title: "Missing step", detail: "A timeline needs steps.", remedy: "assist" });
    const plan = planDirectiveFix("a", linter([issue(), hard], { markdown: "b", mended: 1, left: [hard] }));
    expect(plan).toEqual({ kind: "assist", markdown: "b", mended: 1, problems: ["line 3: Missing step. A timeline needs steps."] });
  });

  it("asks the assistant about every problem when nothing could be mended", () => {
    const plan = planDirectiveFix("a", linter([issue(), issue({ line: 2, title: "Other" })], { markdown: "a", mended: 0, left: [] }));
    expect(plan.kind === "assist" && plan.problems).toHaveLength(2);
  });
});

describe("repairInstruction", () => {
  it("lists each problem and limits the repair to syntax", () => {
    const text = repairInstruction(["line 1: A. b", "line 2: C. d"]);
    expect(text).toContain("- line 1: A. b");
    expect(text).toContain("- line 2: C. d");
    expect(text).toContain("Fix only its syntax");
  });
});
