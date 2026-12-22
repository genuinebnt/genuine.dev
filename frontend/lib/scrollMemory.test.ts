import { describe, expect, it } from "vitest";
import { RESTORE_GIVE_UP_MS, restoreStep, withScrollPosition } from "./scrollMemory";

describe("withScrollPosition", () => {
  it("keeps only the latest offset per url", () => {
    const once = withScrollPosition({}, "/writing", 300);
    expect(withScrollPosition(once, "/writing", 900)).toEqual({ "/writing": 900 });
  });

  it("forgets the oldest urls past the limit", () => {
    let positions = {};
    for (let i = 0; i < 50; i++) positions = withScrollPosition(positions, `/p/${i}`, i);
    expect(Object.keys(positions)).toHaveLength(40);
    expect(positions).not.toHaveProperty("/p/0");
    expect(positions).toHaveProperty("/p/49");
  });
});

describe("restoreStep", () => {
  it("waits while the page is too short, then scrolls the moment it can reach the spot", () => {
    expect(restoreStep(1200, 400, 100)).toEqual({ scrollTo: null, done: false });
    expect(restoreStep(1200, 1500, 300)).toEqual({ scrollTo: 1200, done: true });
  });

  it("settles for the furthest reachable offset when the page never grows enough", () => {
    expect(restoreStep(1200, 400, RESTORE_GIVE_UP_MS)).toEqual({ scrollTo: 400, done: true });
  });

  it("puts a page left at its top back there, since the page before it may have been scrolled", () => {
    expect(restoreStep(0, 0, 0)).toEqual({ scrollTo: 0, done: true });
  });
});
