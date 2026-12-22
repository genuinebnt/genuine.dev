import { describe, expect, it } from "vitest";
import { usualCost, usualRange } from "./estimate";

const estimate = (p50_ms: number, p90_ms: number, cost_p50_micros = 30_000) => ({ runs: 12, p50_ms, p90_ms, cost_p50_micros });

describe("what a long run usually takes", () => {
  it("is a range from the middle run to the slow end, in seconds then minutes", () => {
    expect(usualRange(estimate(41_000, 56_000))).toBe("40 s to 55 s");
    expect(usualRange(estimate(41_000, 150_000))).toBe("40 s to 2.5 min");
    expect(usualRange(estimate(14 * 60_000, 31 * 60_000))).toBe("14 min to 31 min");
  });

  it("is one rounded figure when the two ends round to the same", () => {
    expect(usualRange(estimate(41_000, 42_000))).toBe("about 40 s");
  });

  it("says the cost in cents, and when it is too small to count", () => {
    expect(usualCost(estimate(1, 1, 30_000))).toBe("about 3.0 ¢");
    expect(usualCost(estimate(1, 1, 400))).toBe("under 0.1 ¢");
  });
});
