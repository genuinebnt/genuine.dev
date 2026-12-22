import { describe, expect, it } from "vitest";
import { INSERT_ITEMS } from "./blocks";
import { MAKE_BLOCK_OPTIONS, composeActionsFor, describeAttempt, makeBlockInstruction, verdictOf, type CaretKind } from "./compose";

describe("MAKE_BLOCK_OPTIONS", () => {
  it("offers every markdown directive the Insert menu has, named from its template", () => {
    const fromMenu = INSERT_ITEMS.filter((item) => item.insert.kind === "markdown" && item.insert.source.startsWith(":::")).map((item) => item.id);
    expect(MAKE_BLOCK_OPTIONS.map((option) => option.item.id)).toEqual(fromMenu);
    expect(MAKE_BLOCK_OPTIONS.find((option) => option.item.id === "math")?.item.label).toBe("Equation");
    expect(MAKE_BLOCK_OPTIONS.find((option) => option.item.id === "diagram-sequence")?.directive).toBe("diagram-sequence");
  });

  it("does not offer an image or a code fence, which are not directives", () => {
    const ids = MAKE_BLOCK_OPTIONS.map((option) => option.item.id);
    expect(ids).not.toContain("image");
    expect(ids).not.toContain("code");
  });

  it("names the directive in the instruction", () => {
    const tabs = MAKE_BLOCK_OPTIONS.find((option) => option.directive === "tabs");
    expect(makeBlockInstruction(tabs!)).toContain(":::tabs");
  });
});

describe("composeActionsFor", () => {
  const kinds: CaretKind[] = ["empty", "paragraph", "heading", "code", "list", "table", "directive", "other"];

  it("has actions for every kind of place, each with a unique id and an instruction", () => {
    for (const kind of kinds) {
      const actions = composeActionsFor(kind);
      expect(actions.length, kind).toBeGreaterThan(0);
      expect(new Set(actions.map((action) => action.id)).size, kind).toBe(actions.length);
      for (const action of actions) expect(action.instruction.length, `${kind}/${action.id}`).toBeGreaterThan(20);
    }
  });

  it("offers drafting on an empty line and an outline under a heading", () => {
    expect(composeActionsFor("empty").map((a) => a.id)).toContain("draft-section");
    expect(composeActionsFor("heading").map((a) => a.id)).toContain("outline-under");
  });

  it("only names directives that exist", () => {
    const known = new Set(MAKE_BLOCK_OPTIONS.map((option) => option.directive));
    for (const kind of kinds) {
      for (const action of composeActionsFor(kind)) {
        for (const [, name] of action.instruction.matchAll(/:::([a-z-]+)/g)) expect(known.has(name), `${kind}/${action.id}: :::${name}`).toBe(true);
      }
    }
  });
});

describe("verdictOf", () => {
  it("is verified when the renderer had nothing to say", () => {
    expect(verdictOf([])).toEqual({ kind: "verified" });
  });
  it("lists each problem with its line", () => {
    expect(verdictOf([{ line: 4, message: "unknown directive `:::x`" }])).toEqual({ kind: "needs-a-look", problems: ["line 4: unknown directive `:::x`"] });
  });
});

describe("describeAttempt", () => {
  it("names the directives and how many tries it took", () => {
    expect(describeAttempt(["callout"], 1)).toBe("Uses callout");
    expect(describeAttempt(["callout", "tabs"], 2)).toBe("Uses callout and tabs · tried twice");
    expect(describeAttempt(["a", "b", "c"], 3)).toBe("Uses a, b and c · tried 3 times");
    expect(describeAttempt([], 1)).toBe("Plain Markdown");
  });
});
