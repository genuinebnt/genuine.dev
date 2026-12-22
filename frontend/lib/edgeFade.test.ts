import { describe, expect, it } from "vitest";
import { hiddenEdges } from "./edgeFade";

describe("hiddenEdges", () => {
  it("fades nothing when everything fits", () => {
    expect(hiddenEdges(0, 324, 324.6)).toEqual({ start: false, end: false });
  });

  it("fades only the side with more past it, and both in the middle", () => {
    expect(hiddenEdges(0, 300, 700)).toEqual({ start: false, end: true });
    expect(hiddenEdges(200, 300, 700)).toEqual({ start: true, end: true });
    expect(hiddenEdges(400, 300, 700)).toEqual({ start: true, end: false });
  });

  it("reads a right-to-left strip, whose offset is negative", () => {
    expect(hiddenEdges(-400, 300, 700)).toEqual({ start: true, end: false });
  });
});
