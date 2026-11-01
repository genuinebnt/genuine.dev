import { describe, expect, it } from "vitest";
import { depthBucket } from "./analytics";

describe("depthBucket", () => {
  it("rounds progress down to the quarter the reader passed", () => {
    expect(depthBucket(0)).toBe(0);
    expect(depthBucket(24.9)).toBe(0);
    expect(depthBucket(25)).toBe(25);
    expect(depthBucket(74)).toBe(50);
  });

  it("counts the last stretch as the end", () => {
    expect(depthBucket(98.5)).toBe(100);
    expect(depthBucket(97)).toBe(75);
  });
});
