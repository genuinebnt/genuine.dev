import { describe, expect, it } from "vitest";
import { isScroll, leftBar, startsDrag, tabAt } from "./pillDrag";

describe("startsDrag", () => {
  it("starts after a still hold", () => {
    expect(startsDrag({ heldMs: 300, dx: 1, dy: 2 })).toBe(true);
  });

  it("starts at once on a sideways move, so a quick drag needs no wait", () => {
    expect(startsDrag({ heldMs: 40, dx: 12, dy: 3 })).toBe(true);
  });

  it("leaves a plain tap alone", () => {
    expect(startsDrag({ heldMs: 90, dx: 0, dy: 0 })).toBe(false);
  });

  it("does not turn a vertical scroll into a drag", () => {
    expect(startsDrag({ heldMs: 400, dx: 2, dy: 30 })).toBe(false);
    expect(isScroll({ dx: 2, dy: 30 })).toBe(true);
  });
});

describe("tabAt", () => {
  const spans = [
    { left: 0, right: 80 },
    { left: 88, right: 170 },
    { left: 178, right: 260 },
  ];

  it("finds the tab under the pointer", () => {
    expect(tabAt(spans, 120)).toBe(1);
  });

  it("picks the nearer tab in a gap and the end tab past either end", () => {
    expect(tabAt(spans, 83)).toBe(0);
    expect(tabAt(spans, 175)).toBe(2);
    expect(tabAt(spans, -40)).toBe(0);
    expect(tabAt(spans, 900)).toBe(2);
  });
});

describe("leftBar", () => {
  it("cancels only once the pointer is well off the bar", () => {
    const bar = { top: 100, bottom: 144 };
    expect(leftBar(160, bar)).toBe(false);
    expect(leftBar(230, bar)).toBe(true);
    expect(leftBar(20, bar)).toBe(true);
  });
});
