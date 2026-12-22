import { describe, expect, it } from "vitest";
import { drawsAsLine } from "./drawDiagrams";

describe("which shapes are drawn along their length", () => {
  it("draws a solid stroke", () => {
    expect(drawsAsLine({ stroke: "rgb(1, 2, 3)", strokeDasharray: "none" })).toBe(true);
  });

  it("only fades shapes with no stroke, and keeps dashed lines dashed", () => {
    expect(drawsAsLine({ stroke: "none", strokeDasharray: "none" })).toBe(false);
    expect(drawsAsLine({ stroke: "rgb(1, 2, 3)", strokeDasharray: "4px, 2px" })).toBe(false);
  });
});
