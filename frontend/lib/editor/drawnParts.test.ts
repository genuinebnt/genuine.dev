import { describe, expect, it } from "vitest";
import { fencedBody, partAt, partName, placeOfPart } from "./drawnParts";

const SOURCE = `:::mermaid
flowchart LR
  P[Producer] --> C{Slot free?}
  C -->|yes| W[Write value]
  C -->|no| R[Retry]
:::`;
const drawn = new Set(["P", "C", "W", "R"]);
const line = (n: number) => SOURCE.split("\n")[n - 1];

describe("partName", () => {
  it("reads the name out of the ids Mermaid gives boxes, classes and states", () => {
    expect(partName("mermaid-3-flowchart-C-2")).toBe("C");
    expect(partName("mermaid-3-classId-Cache-0")).toBe("Cache");
    expect(partName("state-Not_Ready-11")).toBe("Not_Ready");
    expect(partName("mermaid-3-actor0")).toBeNull();
  });
});

describe("partAt", () => {
  it("picks the box whose label the cursor is in", () => {
    expect(partAt(line(4), line(4).indexOf("value"), drawn)).toBe("W");
  });
  it("picks the arrow's start while the cursor is on the arrow", () => {
    expect(partAt(line(4), line(4).indexOf("yes"), drawn)).toBe("C");
  });
  it("does not take a label's word for a box of that name", () => {
    expect(partAt("  P[Send to C] --> W", 12, drawn)).toBe("P");
  });
  it("has no box on a line that names none", () => {
    expect(partAt(line(2), 5, drawn)).toBeNull();
  });
});

describe("placeOfPart", () => {
  it("goes just after the box's name where it is first named, which lights that box", () => {
    expect(placeOfPart(SOURCE, "C")).toEqual({ line: 3, column: 20 });
    const retry = placeOfPart(SOURCE, "R")!;
    expect(retry.line).toBe(5);
    expect(partAt(line(retry.line), retry.column - 1, drawn)).toBe("R");
    expect(placeOfPart(SOURCE, "Z")).toBeNull();
  });
});

describe("fencedBody", () => {
  it("drops the fence lines, closed or not", () => {
    expect(fencedBody(SOURCE).split("\n")).toHaveLength(4);
    expect(fencedBody(":::mermaid\nflowchart LR")).toBe("flowchart LR");
  });
});
