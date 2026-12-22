import { describe, expect, it } from "vitest";
import { commits, rowOffset, swipeAxis } from "./rowSwipe";

describe("swipeAxis", () => {
  it("waits until the finger has gone far enough to tell", () => {
    expect(swipeAxis(5, 2)).toBeNull();
  });

  it("leaves a mostly vertical or diagonal move to the page", () => {
    expect(swipeAxis(4, 20)).toBe("page");
    expect(swipeAxis(12, 10)).toBe("page");
    expect(swipeAxis(-14, 5)).toBe("sideways");
  });
});

describe("commits", () => {
  it("acts past a third of the row, in either direction", () => {
    expect(commits(119, 360, true)).toBe(false);
    expect(commits(-120, 360, true)).toBe(true);
  });

  it("never acts on a side with nothing to do, however far the finger went", () => {
    expect(commits(300, 360, false)).toBe(false);
    expect(rowOffset(300, false)).toBeLessThan(40);
  });
});
