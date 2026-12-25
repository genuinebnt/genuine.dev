import { describe, expect, it } from "vitest";
import { phaseOn } from "./moon";

describe("phaseOn", () => {
  it.each([
    ["full in December 2026", Date.UTC(2026, 11, 24, 1), 1],
    ["full in July 2028, when it is eclipsed", Date.UTC(2028, 6, 6, 18), 1],
    ["at its first quarter on the first evening on the moon", Date.UTC(1969, 6, 22, 12), 0.5],
  ])("is %s", (_, at, phase) => expect(phaseOn(new Date(at))).toBeCloseTo(phase, 1));

  it("begins again with every new moon", () => {
    const [before, after] = [Date.UTC(2027, 7, 1), Date.UTC(2027, 7, 3)].map((at) => phaseOn(new Date(at)));
    expect(before).toBeGreaterThan(1.8);
    expect(after).toBeLessThan(0.2);
  });
});
