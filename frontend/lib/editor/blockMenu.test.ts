import { describe, expect, it } from "vitest";
import registry from "./directives.generated.json";
import { blockAiActions, blockInstruction } from "./blockMenu";

const content = (registry as { directives: { name: string; content: boolean }[] }).directives.filter((entry) => entry.content);

describe("blockAiActions", () => {
  it("gives every registered content directive at least explain, turn into and fix arguments", () => {
    expect(content.length).toBeGreaterThan(10);
    for (const entry of content) {
      const ids = blockAiActions(entry.name).map((action) => action.id);
      for (const required of ["explain", "turn_into", "fix_args"]) expect(ids, `:::${entry.name}`).toContain(required);
    }
  });

  it("names the parts of a block made of parts", () => {
    const labels = blockAiActions("tabs").map((action) => action.label);
    expect(labels).toContain("Improve what is inside each tab");
    expect(labels).toContain("Add a tab");
    expect(labels).toContain("Reorder or remove a tab");
    expect(blockAiActions("callout").map((action) => action.id)).not.toContain("add_part");
  });

  it("knows nothing about a name the registry does not have", () => {
    expect(blockAiActions("nope")).toEqual([]);
  });
});

describe("blockInstruction", () => {
  it("asks for one more part about what the author typed, keeping the rest", () => {
    const add = blockAiActions("tabs").find((action) => action.id === "add_part")!;
    const text = blockInstruction("tabs", add, "Reference counts");
    expect(text).toContain("Add one more tab to this tabs block about: Reference counts");
    expect(text).toContain("exactly as they are");
  });
});
