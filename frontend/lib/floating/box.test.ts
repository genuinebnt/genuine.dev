import { describe, expect, it } from "vitest";
import { clampFloat, defaultFloat, expandedBox, LAYOUTS, MIN_HEIGHT_PX, MIN_WIDTH_PX, parseFloatBox, resizeBox, snapsToDock } from "./box";

const screen = { width: 1440, height: 900 };
const NAV = 56;

describe("clampFloat", () => {
  it("keeps the header reachable when dragged past every edge", () => {
    const far = clampFloat({ x: 5000, y: 5000, w: 380, h: 500 }, screen, NAV);
    expect(far.x).toBeLessThanOrEqual(screen.width - 120);
    expect(far.y).toBeLessThan(screen.height);
    const near = clampFloat({ x: -5000, y: -5000, w: 380, h: 500 }, screen, NAV);
    expect(near.x + near.w).toBeGreaterThanOrEqual(120);
    expect(near.y).toBe(NAV);
  });

  it("shrinks a box taller than the window after the window got smaller", () => {
    expect(clampFloat({ x: 100, y: 100, w: 380, h: 800 }, { width: 1000, height: 600 }, NAV).h).toBeLessThanOrEqual(600 - NAV);
  });

  it("raises a box that is too small to the minimum", () => {
    const box = clampFloat({ x: 100, y: 100, w: 100, h: 100 }, screen, NAV);
    expect([box.w, box.h]).toEqual([MIN_WIDTH_PX, MIN_HEIGHT_PX]);
  });
});

describe("resizeBox", () => {
  const start = { x: 400, y: 200, w: 500, h: 400 };

  it("moves the opposite side not at all when a corner is dragged", () => {
    const box = resizeBox(start, "nw", -100, -50, screen, NAV);
    expect(box).toEqual({ x: 300, y: 150, w: 600, h: 450 });
    expect([box.x + box.w, box.y + box.h]).toEqual([900, 600]);
  });

  it("stops at the minimum instead of sliding the box along", () => {
    const box = resizeBox(start, "w", 450, 0, screen, NAV);
    expect(box.w).toBe(MIN_WIDTH_PX);
    expect(box.x + box.w).toBe(900);
  });

  it("stops at the window's edges and under the header", () => {
    const box = resizeBox(start, "ne", 9999, -9999, screen, NAV);
    expect(box.x + box.w).toBe(screen.width);
    expect(box.y).toBe(NAV);
    expect(box.y + box.h).toBe(600);
  });
});

describe("layouts", () => {
  it("fit inside the window and the header, and meet the minimum, on a laptop and a small tablet", () => {
    for (const viewport of [screen, { width: 1024, height: 700 }]) {
      for (const layout of LAYOUTS) {
        const box = layout.place(viewport, NAV);
        expect(box.x, layout.id).toBeGreaterThanOrEqual(0);
        expect(box.y, layout.id).toBeGreaterThanOrEqual(NAV);
        expect(box.x + box.w, layout.id).toBeLessThanOrEqual(viewport.width);
        expect(box.y + box.h, layout.id).toBeLessThanOrEqual(viewport.height);
        expect(box.w, layout.id).toBeGreaterThanOrEqual(MIN_WIDTH_PX);
        expect(box.h, layout.id).toBeGreaterThanOrEqual(MIN_HEIGHT_PX);
      }
    }
  });

  it("expands to something larger than the first place a pane floats to", () => {
    const first = defaultFloat(screen, NAV);
    const expanded = expandedBox(screen, NAV);
    expect(expanded.w).toBeGreaterThan(first.w);
    expect(expanded.h).toBeGreaterThan(first.h);
  });
});

describe("docking and storage", () => {
  it("docks only when let go in the right edge zone", () => {
    expect(snapsToDock(1430, screen)).toBe(true);
    expect(snapsToDock(900, screen)).toBe(false);
  });

  it("ignores stored boxes that are not four finite numbers", () => {
    expect(parseFloatBox({ x: 1, y: 2, w: 380, h: 500 })).toEqual({ x: 1, y: 2, w: 380, h: 500 });
    expect(parseFloatBox({ x: 1, y: 2, w: "380", h: 500 })).toBeNull();
    expect(parseFloatBox(null)).toBeNull();
  });
});
