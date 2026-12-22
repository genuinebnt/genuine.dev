import { describe, expect, it } from "vitest";
import { fitsColumn, stackedFlowchart } from "./mermaidSource";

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

describe("fitsColumn", () => {
  it("judges a chart by the width its smallest text needs, not by its own", () => {
    expect(fitsColumn({ width: 400, text: 13 }, 358)).toBe(true);
    expect(fitsColumn({ width: 430, text: 13 }, 358)).toBe(false);
  });

  it("lets a chart without words shrink", () => {
    expect(fitsColumn({ width: 2000, text: null }, 358)).toBe(true);
  });
});
