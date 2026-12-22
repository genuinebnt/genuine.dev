import { describe, expect, it } from "vitest";
import { ARTICLE_GIVE_UP_MS, RESTORE_GIVE_UP_MS, blockAtTop, restoreStep, withScrollPosition } from "./scrollMemory";

describe("withScrollPosition", () => {
  it("keeps only the latest offset per url", () => {
    const once = withScrollPosition({}, "/writing", { y: 300 });
    expect(withScrollPosition(once, "/writing", { y: 900 })).toEqual({ "/writing": { y: 900 } });
  });

  it("forgets the oldest urls past the limit", () => {
    let positions = {};
    for (let i = 0; i < 50; i++) positions = withScrollPosition(positions, `/p/${i}`, { y: i });
    expect(Object.keys(positions)).toHaveLength(40);
    expect(positions).not.toHaveProperty("/p/0");
    expect(positions).toHaveProperty("/p/49");
  });
});

describe("blockAtTop", () => {
  const tops = [-500, -120, 0, 340];
  const found = (from: number) => blockAtTop(tops.length, (block) => (tops[block] ?? 0) + from);

  it("finds the block that the top of the window cuts through, or that starts right there", () => {
    expect(found(0)).toBe(2);
    expect(found(100)).toBe(1);
  });

  it("finds none above the first block, and the last one below the text", () => {
    expect(found(501)).toBe(-1);
    expect(found(-900)).toBe(3);
  });
});

describe("restoreStep", () => {
  it("waits while the page is too short, then scrolls the moment it can reach the spot", () => {
    expect(restoreStep(1200, 400, 100)).toEqual({ scrollTo: null, done: false });
    expect(restoreStep(1200, 1500, 300)).toEqual({ scrollTo: 1200, done: true });
  });

  it("waits longer for an article that is not there yet, and leaves the page alone when it never comes", () => {
    expect(restoreStep(null, 400, RESTORE_GIVE_UP_MS)).toEqual({ scrollTo: null, done: false });
    expect(restoreStep(null, 400, ARTICLE_GIVE_UP_MS)).toEqual({ scrollTo: null, done: true });
  });

  it("settles for the furthest reachable offset when the page never grows enough", () => {
    expect(restoreStep(1200, 400, RESTORE_GIVE_UP_MS)).toEqual({ scrollTo: 400, done: true });
  });

  it("puts a page left at its top back there, since the page before it may have been scrolled", () => {
    expect(restoreStep(0, 0, 0)).toEqual({ scrollTo: 0, done: true });
  });
});
