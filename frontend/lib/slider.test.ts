import { describe, expect, it } from "vitest";
import { percentOf, snapToStep, valueAtPointer, valueForKey } from "./slider";

describe("slider", () => {
  it("snaps a pointer position to the nearest step and keeps it on the track", () => {
    expect(valueAtPointer(150, 100, 200, 0, 4, 1)).toBe(1);
    expect(valueAtPointer(10, 100, 200, 0, 4, 1)).toBe(0);
    expect(valueAtPointer(900, 100, 200, 0, 4, 1)).toBe(4);
  });

  it("snaps to steps counted from the minimum, not from zero", () => {
    expect(snapToStep(13, 10, 30, 5)).toBe(15);
    expect(snapToStep(26, 10, 30, 5)).toBe(25);
  });

  it("does not divide by a zero-width track", () => {
    expect(valueAtPointer(5, 0, 0, 2, 8, 1)).toBe(2);
  });

  it("places the thumb as a share of the track", () => {
    expect(percentOf(1, 0, 4)).toBe(25);
    expect(percentOf(3, 3, 3)).toBe(0);
  });

  it("steps with the arrows, jumps with Page and the ends, and ignores other keys", () => {
    expect(valueForKey("ArrowRight", 2, 0, 4, 1)).toBe(3);
    expect(valueForKey("ArrowDown", 0, 0, 4, 1)).toBe(0);
    expect(valueForKey("End", 1, 0, 4, 1)).toBe(4);
    expect(valueForKey("Home", 3, 0, 4, 1)).toBe(0);
    expect(valueForKey("PageUp", 100, 0, 1000, 10)).toBe(200);
    expect(valueForKey("a", 1, 0, 4, 1)).toBeNull();
  });
});
