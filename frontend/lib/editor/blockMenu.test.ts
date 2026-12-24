import { describe, expect, it } from "vitest";
import registry from "./directives.generated.json";
import { blockAiActions, blockAnswerProblem, blockInstruction } from "./blockMenu";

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

describe("blockAnswerProblem", () => {
  const block = ':::signals\n:::signal "Decision"\nWe picked a single table, because it was the `jobs` one, 30 seconds a lease.\n:::\n:::';
  const action = (id: string, part: string | null = null) => ({ id, part, label: "", asks: null }) as Parameters<typeof blockAnswerProblem>[0];

  it("lets an improvement cut and reword", () => {
    expect(blockAnswerProblem(action("improve_inside"), block, block.replace("We picked a single table, because it was the", "We picked one table,"))).toBeNull();
  });

  it("sends back an improvement that renames a part, brings a figure, drops a code span or grows", () => {
    const problem = (from: string, to: string) => blockAnswerProblem(action("improve_inside"), block, block.replace(from, to));
    expect(problem('"Decision"', '"Single-table design"')).toContain("Decision");
    expect(problem("30 seconds", "45 seconds")).toContain("45");
    expect(problem("`jobs`", "jobs")).toContain("`jobs`");
    expect(problem("a lease.", "a lease, which also gives point-in-time recovery.")).toContain("longer");
  });

  it("holds an added part to one, with the others as they were", () => {
    const add = action("add_part", "signal");
    const more = (parts: string) => block.replace(/:::$/, `${parts}:::`);
    expect(blockAnswerProblem(add, block, more(':::signal "Result"\nIt held.\n:::\n'))).toBeNull();
    expect(blockAnswerProblem(add, block, block)).toContain("exactly one");
    expect(blockAnswerProblem(add, block, more(':::signal "Result"\nIt held.\n:::\n').replace("Decision", "Choice"))).toContain("Decision");
  });

  it("lets a reorder remove a part but not bring one", () => {
    expect(blockAnswerProblem(action("reorder_parts", "signal"), block, ":::signals\n:::")).toBeNull();
    expect(blockAnswerProblem(action("reorder_parts", "signal"), block, block.replace("Decision", "Other"))).toContain("Other");
  });
});
