import { describe, expect, it } from "vitest";
import { answered, leaningTo, putOff, verdictOf, verdictForKey } from "./deck";

describe("verdictOf", () => {
  it("decides by the direction of a long drag and springs back from a short one", () => {
    expect(verdictOf(140, 10, 500, 320)).toBe("apply");
    expect(verdictOf(-140, -10, 500, 320)).toBe("dismiss");
    expect(verdictOf(5, -130, 500, 320)).toBe("later");
    expect(verdictOf(30, 4, 600, 320)).toBeNull();
    expect(verdictOf(5, 140, 500, 320)).toBeNull();
  });

  it("counts a quick short flick", () => {
    expect(verdictOf(48, 0, 60, 320)).toBe("apply");
    expect(verdictOf(48, 0, 900, 320)).toBeNull();
  });

  it("takes the larger movement of a diagonal drag", () => {
    expect(verdictOf(120, -90, 500, 320)).toBe("apply");
    expect(verdictOf(60, -130, 500, 320)).toBe("later");
  });
});

describe("the deck order", () => {
  it("shows a stamp only once the card has really moved", () => {
    expect(leaningTo(10, 0)).toBeNull();
    expect(leaningTo(60, 5)).toBe("apply");
    expect(leaningTo(-60, 5)).toBe("dismiss");
    expect(leaningTo(5, -60)).toBe("later");
  });

  it("puts a card off to the back and drops one that was answered", () => {
    expect(putOff(["a", "b", "c"])).toEqual(["b", "c", "a"]);
    expect(putOff(["a"])).toEqual(["a"]);
    expect(answered(["a", "b", "c"], "a")).toEqual(["b", "c"]);
  });

  it("maps the arrow keys", () => {
    expect([verdictForKey("ArrowRight"), verdictForKey("ArrowLeft"), verdictForKey("ArrowUp"), verdictForKey("a")]).toEqual(["apply", "dismiss", "later", null]);
  });
});
