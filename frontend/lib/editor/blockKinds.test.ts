import { describe, expect, it } from "vitest";
import { kindOf, nameOfKind, nounOf } from "./blockKinds";
import { kindAsked } from "./kindAsked";

describe("kindOf", () => {
  it("tells what Mermaid draws, and a still sequence from a drawing told in steps", () => {
    expect(kindOf(":::mermaid\nsequenceDiagram\n  a->>b: hi\n:::")).toBe("sequence");
    expect(kindOf(":::mermaid\n%% who\nstateDiagram-v2\n  [*] --> A\n:::")).toBe("states");
    expect(kindOf(":::mermaid\nflowchart LR\n  a --> b\n:::")).toBe("mermaid");
    expect(kindOf(':::step-by-step\n:::step "a"\n<svg/>\n:::\n:::')).toBe("step-by-step");
  });

  it("reads the ids old posts were written with", () => {
    expect(kindOf(":::diagram-sequence\n:::")).toBe("step-by-step");
    expect(kindOf(":::svg\n<svg/>\n:::")).toBe("diagram");
  });

  it("tells plain Markdown apart, and leaves running text alone", () => {
    expect(["- a\n- b", "- [ ] a", "1. a", "> a", "```rust\nx\n```", "| a | b |\n|---|---|\n| 1 | 2 |"].map(kindOf)).toEqual(["bullets", "tasks", "numbers", "blockquote", "code", "table"]);
    expect(kindOf("Just words.")).toBeNull();
  });
});

describe("names", () => {
  it("reads right in a sentence", () => {
    expect(["step-by-step", "diagram", "mermaid", "tabs", "chart"].map(nounOf)).toEqual(["step-by-step drawing", "SVG drawing", "Mermaid diagram", "tabs block", "chart"]);
    expect(nameOfKind("diagram-sequence")).toBe("Step-by-step drawing");
  });
});

describe("kindAsked", () => {
  it("reads an id, whatever is said around it", () => {
    expect(kindAsked("convert to a flow diagram :::flow", "sequence")).toEqual({ to: "flow", bare: true });
    expect(kindAsked(":::step-by-step", "sequence")).toEqual({ to: "step-by-step", bare: true });
    expect(kindAsked("make it :::diagram-sequence with four steps", "sequence")).toMatchObject({ to: "step-by-step" });
  });

  it("reads a name in plain words", () => {
    expect(kindAsked("Turn this into a table", "chart")).toEqual({ to: "table", bare: true });
    expect(kindAsked("convert this diagram to a step-by-step drawing", "sequence")).toEqual({ to: "step-by-step", bare: true });
    expect(kindAsked("make it a bulleted list, one point for each row", "table")).toEqual({ to: "bullets", bare: false });
    expect(kindAsked("redraw it as a sequence diagram", "flow")).toEqual({ to: "sequence", bare: true });
    expect(kindAsked("please turn it into a flowchart", "sequence")).toEqual({ to: "flow", bare: true });
  });

  it("leaves a change to the block, and a question, alone", () => {
    for (const asked of ["Add a chart below it", "Make it a bit shorter", "Turn the queue into two queues", "What is a sequence diagram?", "Change the title to Table of contents", "Make the chart sorted"]) expect(kindAsked(asked, "mermaid"), asked).toBeNull();
    expect(kindAsked("turn it into a chart with fewer bars", "chart")).toBeNull();
  });
});
