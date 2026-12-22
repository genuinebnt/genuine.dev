import { describe, expect, it } from "vitest";
import { releaseVelocity, withSample, type DragSample } from "./flick";

const drag = (...points: [px: number, at: number][]) => points.reduce<DragSample[]>((samples, [px, at]) => withSample(samples, { px, at }), []);

describe("releaseVelocity", () => {
  it("measures the end of the drag, not its average", () => {
    const slowThenFlick = drag([0, 0], [10, 400], [12, 800], [20, 820], [60, 860]);
    expect(releaseVelocity(slowThenFlick, 860)).toBeGreaterThan(0.6);
  });

  it("is zero when the finger rested before letting go", () => {
    expect(releaseVelocity(drag([0, 0], [40, 20], [90, 40]), 400)).toBe(0);
  });
});
