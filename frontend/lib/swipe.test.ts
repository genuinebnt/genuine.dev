import { describe, expect, it } from "vitest";
import { swipeBetweenParts } from "./swipe";

describe("swipeBetweenParts", () => {
  it("goes back on a swipe from the left edge to the right", () => {
    expect(swipeBetweenParts({ x: 10, y: 400 }, { x: 140, y: 410 }, 390)).toBe("previous");
  });

  it("goes forward on a swipe from the right edge to the left", () => {
    expect(swipeBetweenParts({ x: 380, y: 400 }, { x: 250, y: 395 }, 390)).toBe("next");
  });

  it("ignores a swipe that does not start at an edge, such as scrolling a wide code block", () => {
    expect(swipeBetweenParts({ x: 200, y: 400 }, { x: 40, y: 400 }, 390)).toBeNull();
  });

  it("ignores a mostly vertical drag from the edge", () => {
    expect(swipeBetweenParts({ x: 10, y: 300 }, { x: 100, y: 520 }, 390)).toBeNull();
  });

  it("ignores a short flick", () => {
    expect(swipeBetweenParts({ x: 10, y: 400 }, { x: 50, y: 400 }, 390)).toBeNull();
  });
});
