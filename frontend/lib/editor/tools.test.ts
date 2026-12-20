import { describe, expect, it } from "vitest";
import { MAKE_BLOCK_OPTIONS, composeActionsFor } from "./compose";
import { TOOLS, toolStates, toolsFor, type CaretKind } from "./tools";

const KINDS: CaretKind[] = ["empty", "paragraph", "heading", "code", "list", "table", "directive", "other"];

describe("TOOLS", () => {
  it("has a unique id for every tool, because the menus key on it", () => {
    const ids = TOOLS.map((tool) => tool.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("only names directives the Insert menu has", () => {
    const known = new Set(MAKE_BLOCK_OPTIONS.map((option) => option.directive));
    for (const tool of TOOLS) {
      for (const [, name] of tool.instruction.matchAll(/:::([a-z-]+)/g)) expect(known.has(name), `${tool.id}: :::${name}`).toBe(true);
    }
  });

  it("gives every kind of place at least one tool", () => {
    for (const kind of KINDS) expect(toolsFor(kind, false).length, kind).toBeGreaterThan(0);
  });
});

describe("toolStates", () => {
  it("greys a code tool in a paragraph and says what it needs", () => {
    const test = toolStates("paragraph", false).find((state) => state.tool.id === "add-test");
    expect(test).toMatchObject({ enabled: false, why: "needs a code block" });
  });

  it("keeps a tool that reads the selection off until there is one", () => {
    expect(toolStates("paragraph", false).find((state) => state.tool.id === "define-term")).toMatchObject({ enabled: false, why: "needs selected text" });
    expect(toolStates("paragraph", true).find((state) => state.tool.id === "define-term")?.enabled).toBe(true);
  });

  it("offers a whole-post tool anywhere", () => {
    for (const kind of KINDS) expect(toolStates(kind, false).find((state) => state.tool.id === "tldr")?.enabled, kind).toBe(true);
  });
});

describe("the /ai menu", () => {
  it("leaves out tools that need selected text, since there is none at a bare caret, and whole-post tools", () => {
    const ids = composeActionsFor("paragraph").map((action) => action.id);
    expect(ids).not.toContain("define-term");
    expect(ids).not.toContain("tldr");
    expect(ids).toContain("tighten");
  });

  it("marks a tool that changes the block as such, and one that adds a block as not", () => {
    const tighten = composeActionsFor("paragraph").find((action) => action.id === "tighten");
    const diagram = composeActionsFor("paragraph").find((action) => action.id === "diagram-for");
    expect([tighten?.onBlock, diagram?.onBlock]).toEqual([true, false]);
  });

  it("lists a code block's tools in registry order, with the ones that need a selection left out", () => {
    expect(composeActionsFor("code").map((action) => action.id)).toEqual(["explain-code", "add-test", "code-variants", "complexity-note", "write-before"]);
  });
});
