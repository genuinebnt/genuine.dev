import { describe, expect, it } from "vitest";
import { dragStarted, nearestSide, parseSide, sideForKey } from "./dock";

describe("dock", () => {
  it("snaps to the corner on the pointer's half of the screen", () => {
    expect(nearestSide(100, 1000)).toBe("left");
    expect(nearestSide(600, 1000)).toBe("right");
  });

  it("treats a small wobble as a click, not a drag", () => {
    expect(dragStarted(2, 3)).toBe(false);
    expect(dragStarted(6, 0)).toBe(true);
  });

  it("falls back to the left corner for a missing or unknown stored value", () => {
    expect(parseSide(null)).toBe("left");
    expect(parseSide("top")).toBe("left");
    expect(parseSide("right")).toBe("right");
  });

  it("moves with the left and right arrows only", () => {
    expect(sideForKey("ArrowRight")).toBe("right");
    expect(sideForKey("ArrowUp")).toBeNull();
  });
});
