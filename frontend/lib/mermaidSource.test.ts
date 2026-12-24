import { describe, expect, it } from "vitest";
import { directionOf, firstRead, fitsColumn, stackedFlowchart } from "./mermaidSource";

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

describe("firstRead", () => {
  const box = (name: string, left: number, top: number, height = 40) => ({ name, left, right: left + 100, top, bottom: top + height });

  it("starts in the left one of two groups that nothing links, though the other is taller and written first", () => {
    const source = "flowchart TB\n subgraph after\n P2 --> L2\n end\n subgraph before\n P1 --> L1\n end";
    const boxes = [box("P2", 393, 55, 63), box("L2", 316, 178), box("P1", 76, 136), box("L1", 32, 240)];
    expect(firstRead(boxes, directionOf(source), ["L_P2_L2_0", "L_P1_L1_0"])?.name).toBe("P1");
  });

  it("starts at the root of a chart that runs down, wherever it stands", () => {
    const boxes = [box("root", 300, 0), box("leaf", 0, 100)];
    expect(firstRead(boxes, directionOf("graph TD\n root --> leaf"), ["L_root_leaf_0"])?.name).toBe("root");
    expect(firstRead(boxes, directionOf("stateDiagram-v2\n root --> leaf"), ["edge0"])?.name).toBe("root");
  });

  it("starts at the end a sideways or upward chart runs from", () => {
    const link = ["L_start_end_0"];
    expect(firstRead([box("end", 200, 0), box("start", 0, 50)], directionOf("flowchart LR\n start --> end"), link)?.name).toBe("start");
    expect(firstRead([box("end", 0, 0), box("start", 200, 50)], directionOf("flowchart RL\n start --> end"), link)?.name).toBe("start");
    expect(firstRead([box("end", 0, 0), box("start", 200, 100)], directionOf("flowchart BT\n start --> end"), link)?.name).toBe("start");
  });

  it("has no box to start at in a chart without any", () => {
    expect(firstRead([], "TB", [])).toBeUndefined();
  });
});
