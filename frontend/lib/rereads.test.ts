import { describe, expect, it } from "vitest";
import { RereadTracker } from "./rereads";

describe("RereadTracker", () => {
  it("reports nothing for a reader who only went down the page", () => {
    const tracker = new RereadTracker();
    [1, 2, 3, 4].forEach((paragraph) => tracker.reach(paragraph));
    expect(tracker.mostReread()).toBeNull();
  });

  it("counts a return to a paragraph that was already passed", () => {
    const tracker = new RereadTracker();
    [1, 2, 3, 4, 5, 2, 5, 3, 4, 2].forEach((paragraph) => tracker.reach(paragraph));
    expect(tracker.mostReread()).toBe(2);
  });

  it("prefers the earlier paragraph when two were returned to equally", () => {
    const tracker = new RereadTracker();
    [1, 2, 3, 4, 3, 4, 2, 3, 4].forEach((paragraph) => tracker.reach(paragraph));
    expect(tracker.mostReread()).toBe(3);
    const tie = new RereadTracker();
    [1, 2, 3, 4, 3, 4, 2, 4].forEach((paragraph) => tie.reach(paragraph));
    expect(tie.mostReread()).toBe(2);
  });
});
