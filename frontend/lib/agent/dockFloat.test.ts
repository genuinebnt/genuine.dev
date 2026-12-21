import { describe, expect, it } from "vitest";
import { clampFloat, defaultFloat, parseFloatBox, snapsToDock } from "./dockFloat";

const screen = { width: 1440, height: 900 };

describe("floating assistant panel", () => {
  it("first floats beside the right edge, under the header", () => {
    const box = defaultFloat(screen, 56);
    expect(box.x + box.w).toBeLessThan(screen.width);
    expect(box.y).toBeGreaterThanOrEqual(56);
  });

  it("keeps the header reachable when dragged past every edge", () => {
    const far = clampFloat({ x: 5000, y: 5000, w: 380, h: 500 }, screen, 56);
    expect(far.x).toBeLessThanOrEqual(screen.width - 120);
    expect(far.y).toBeLessThan(screen.height);
    const near = clampFloat({ x: -5000, y: -5000, w: 380, h: 500 }, screen, 56);
    expect(near.x + near.w).toBeGreaterThanOrEqual(120);
    expect(near.y).toBe(56);
  });

  it("shrinks a box taller than the window after the window got smaller", () => {
    const box = clampFloat({ x: 100, y: 100, w: 380, h: 800 }, { width: 1000, height: 600 }, 56);
    expect(box.h).toBeLessThanOrEqual(600 - 56);
  });

  it("docks only when let go in the right edge zone", () => {
    expect(snapsToDock(1430, screen)).toBe(true);
    expect(snapsToDock(900, screen)).toBe(false);
  });

  it("ignores stored boxes that are not four finite numbers", () => {
    expect(parseFloatBox('{"x":1,"y":2,"w":380,"h":500}')).toEqual({ x: 1, y: 2, w: 380, h: 500 });
    expect(parseFloatBox('{"x":1,"y":2,"w":"380","h":500}')).toBeNull();
    expect(parseFloatBox("not json")).toBeNull();
    expect(parseFloatBox(null)).toBeNull();
  });
});
