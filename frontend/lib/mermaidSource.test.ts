import { describe, expect, it } from "vitest";
import { stackedFlowchart } from "./mermaidSource";

describe("stackedFlowchart", () => {
  it("turns a flowchart that runs across, and leaves a group's own direction", () => {
    const source = "%% the pipeline\nflowchart LR\n  subgraph g\n    direction LR\n    a --> b\n  end";
    expect(stackedFlowchart(source)).toBe(source.replace("flowchart LR", "flowchart TB"));
    expect(stackedFlowchart("graph RL; a-->b")).toBe("graph TB; a-->b");
  });

  it("has nothing to turn in a flowchart that runs down or in another kind of diagram", () => {
    expect(stackedFlowchart("flowchart TD\n a --> LR")).toBeNull();
    expect(stackedFlowchart("sequenceDiagram\n a->>b: graph LR")).toBeNull();
  });
});
