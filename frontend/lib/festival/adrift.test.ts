import { describe, expect, it } from "vitest";
import { fitIn } from "./adrift";

const PHONE = { from: 0, to: 15 };
const COMPUTER = { from: 1401, to: 1440 };

describe("what drifts in a margin", () => {
  it.each([PHONE, COMPUTER])("stays whole at both ends of its sway in %o", (strip) => {
    for (const half of [1.5, 7, 9.6]) for (const along of [0, 0.5, 1]) {
      const { x, sway, size } = fitIn(strip, half, 13, along);
      expect(x - sway - half * size).toBeGreaterThanOrEqual(strip.from - 1e-9);
      expect(x + sway + half * size).toBeLessThanOrEqual(strip.to + 1e-9);
    }
  });

  it("gives up its sway before its size", () => {
    expect(fitIn(PHONE, 7, 8)).toEqual({ x: 7.5, sway: 0.5, size: 1 });
  });
});
