import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { MAKE_BLOCK_OPTIONS, composeActionsFor } from "./compose";
import { CHAT_PROMPTS, STRIP_TOOLS, TOOLS, toolById, toolStates, toolsFor, type CaretKind } from "./tools";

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

describe("the registry contract", () => {
  it("gives every tool a skill, an output kind, its checks and a cost hint", () => {
    for (const tool of TOOLS) {
      expect(tool.skill.name, tool.id).toBeTruthy();
      expect(tool.skill.version, tool.id).toBeGreaterThanOrEqual(1);
      expect(["diff", "insert", "note", "panel"], tool.id).toContain(tool.output);
      expect(tool.checks.length, tool.id).toBeGreaterThan(0);
      expect(["local", "cheap", "model"], tool.id).toContain(tool.cost);
      expect(tool.instruction.trim(), `${tool.id} needs an instruction, which is also what the assistant is given`).not.toBe("");
    }
  });

  it("names each skill once, so a skill's version belongs to one tool", () => {
    const names = TOOLS.map((tool) => tool.skill.name);
    expect(new Set(names).size).toBe(names.length);
  });

  it("makes the strip's buttons registry tools that rewrite the selection as a diff", () => {
    expect(STRIP_TOOLS.map((tool) => tool.label)).toEqual(["Rewrite", "Shorten", "Expand", "Fix tone"]);
    for (const tool of STRIP_TOOLS) expect([tool.scope, tool.output, tool.needsSelection]).toEqual(["selection", "diff", true]);
  });

  it("finds a tool by the id the assistant sends and nothing for a made-up one", () => {
    expect(toolById("shorten")?.label).toBe("Shorten");
    expect(toolById("rm-rf")).toBeUndefined();
  });
});

describe("the assistant's copy of the registry", () => {
  // The backend's `editor.run_tool` reads this file, so the assistant can run exactly the tools the editor lists.
  const file = resolve(__dirname, "../../../backend/src/infra/agent/domains/editor/tools.json");
  const current = `${JSON.stringify(TOOLS, null, 2)}\n`;

  it("is the registry as data (regenerate it with UPDATE_TOOLS_JSON=1 npx vitest run lib/editor/tools.test.ts)", () => {
    if (process.env.UPDATE_TOOLS_JSON) writeFileSync(file, current);
    expect(readFileSync(file, "utf8")).toBe(current);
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
    expect(composeActionsFor("code").map((action) => action.id)).toEqual(["explain-code", "add-test", "code-variants", "state-matrix", "complexity-note", "types-diagram", "version-stamp", "write-before"]);
  });
});

describe("CHAT_PROMPTS", () => {
  it("has a distinct label for each chip the AI tab shows", () => {
    expect(new Set(CHAT_PROMPTS.map((chip) => chip.label)).size).toBe(CHAT_PROMPTS.length);
  });
});

describe("the strip's rewrites", () => {
  it("ask for the new text only, because the answer replaces the selection word for word", () => {
    for (const tool of STRIP_TOOLS) expect(tool.instruction, tool.label).toMatch(/Answer with the new text only\.$/);
  });
});

describe("the code tools", () => {
  const handled = ["types-diagram", "version-stamp", "error-decoder", "complexity-note", "command-explainer", "regex-explainer"];

  it("each open a card and name the check that makes their answer trustworthy", () => {
    for (const id of handled) {
      const tool = toolById(id);
      expect(tool?.handler, id).toBeTruthy();
      expect(tool?.group, id).toBe("Code");
    }
    expect(toolById("regex-explainer")?.checks).toContain("regex-run");
    expect(toolById("types-diagram")?.checks).toEqual(["parse", "mermaid-lint"]);
    expect(toolById("version-stamp")?.checks).toEqual(["package-info"]);
  });

  it("keeps the two tools that need a selection out of the /ai menu until there is one", () => {
    expect(toolById("command-explainer")?.needsSelection).toBe(true);
    expect(toolById("regex-explainer")?.needsSelection).toBe(true);
  });
});
