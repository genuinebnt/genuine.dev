import { describe, expect, it } from "vitest";
import { monthStep } from "./monthSwipe";

describe("monthStep", () => {
  it("turns to the next month past a third of the width, and to the one before the other way", () => {
    expect(monthStep(-130, 360, 0)).toBe(1);
    expect(monthStep(130, 360, 0)).toBe(-1);
    expect(monthStep(-100, 360, 0)).toBe(0);
  });

  it("turns on a short flick, not on a slipped tap", () => {
    expect(monthStep(-40, 360, -0.8)).toBe(1);
    expect(monthStep(-8, 360, -3)).toBe(0);
  });

  it("stays when the finger is flicked back after a long drag", () => {
    expect(monthStep(-200, 360, 0.9)).toBe(0);
  });
});
