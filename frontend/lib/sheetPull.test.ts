import { describe, expect, it } from "vitest";
import { releaseVelocity, shouldClose, withSample, type PullSample } from "./sheetPull";

const pull = (...points: [y: number, at: number][]) => points.reduce<PullSample[]>((samples, [y, at]) => withSample(samples, { y, at }), []);

describe("shouldClose", () => {
  it("closes on a long pull and on a quick flick, not on a short slow one or an upward drag", () => {
    expect(shouldClose(140, 0)).toBe(true);
    expect(shouldClose(40, 0.8)).toBe(true);
    expect(shouldClose(40, 0.1)).toBe(false);
    expect(shouldClose(-80, 0)).toBe(false);
  });

  it("ignores a tap that barely moved, however fast", () => {
    expect(shouldClose(6, 6)).toBe(false);
  });

  it("stays open when the finger is flicked back up after a long pull", () => {
    expect(shouldClose(160, -1.2)).toBe(false);
  });
});

describe("releaseVelocity", () => {
  it("measures the end of the pull, not its average", () => {
    const slowThenFlick = pull([0, 0], [10, 400], [12, 800], [20, 820], [60, 860]);
    expect(releaseVelocity(slowThenFlick, 860)).toBeGreaterThan(0.6);
  });

  it("is zero when the finger rested before letting go", () => {
    expect(releaseVelocity(pull([0, 0], [40, 20], [90, 40]), 400)).toBe(0);
  });
});
