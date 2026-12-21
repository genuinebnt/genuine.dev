import { describe, expect, it } from "vitest";
import { swipeDirection } from "./swipe";

describe("swipe between steps", () => {
  it("turns forward on a swipe to the left and back on one to the right", () => {
    expect(swipeDirection(-90, 8, 200)).toBe("next");
    expect(swipeDirection(90, -8, 200)).toBe("back");
  });

  it("ignores short, slow and mostly vertical touches", () => {
    expect(swipeDirection(-30, 0, 100)).toBeNull();
    expect(swipeDirection(-120, 0, 900)).toBeNull();
    expect(swipeDirection(-80, 70, 200)).toBeNull();
  });
});
