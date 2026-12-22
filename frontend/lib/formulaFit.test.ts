import { describe, expect, it } from "vitest";
import { fitShare } from "./formulaFit";

describe("fitShare", () => {
  it("shrinks a formula that is a hair too wide until it fits", () => {
    const share = fitShare(371, 358);
    expect(share).toBeLessThan(1);
    expect(371 * share).toBeLessThanOrEqual(358);
  });

  it("leaves one that fits, and one that would have to become small, at its own size", () => {
    expect(fitShare(300, 358)).toBe(1);
    expect(fitShare(358, 358)).toBe(1);
    expect(fitShare(459, 358)).toBe(1);
    expect(fitShare(0, 0)).toBe(1);
  });
});
