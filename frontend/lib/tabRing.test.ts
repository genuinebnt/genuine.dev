import { describe, expect, it } from "vitest";
import { ringAngles } from "./tabRing";

describe("ringAngles", () => {
  it("starts at the top and has not moved at zero", () => {
    const { from, to } = ringAngles(0);
    expect(from).toBeCloseTo(-Math.PI / 2);
    expect(to).toBe(from);
  });

  it("is half a turn at fifty percent and a full turn at a hundred", () => {
    expect(ringAngles(50).to - ringAngles(50).from).toBeCloseTo(Math.PI);
    expect(ringAngles(100).to - ringAngles(100).from).toBeCloseTo(Math.PI * 2);
  });

  it("clamps a reading outside 0 to 100", () => {
    expect(ringAngles(140).to).toBeCloseTo(ringAngles(100).to);
    expect(ringAngles(-5).to).toBeCloseTo(ringAngles(0).to);
  });
});
