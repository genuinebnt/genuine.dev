import { describe, expect, it } from "vitest";
import { arrange, clampPoint, dragStarted, nudgeForKey, parsePlace, placeFromPoint, pointFromPlace } from "./placement";

const pill = { width: 54, height: 54 };
const vp = { width: 1000, height: 800, top: 100 };

describe("placement", () => {
  it("keeps the pill wholly inside the viewport, below the header", () => {
    expect(clampPoint({ x: -50, y: 0 }, pill, vp)).toEqual({ x: 8, y: 108 });
    expect(clampPoint({ x: 5000, y: 5000 }, pill, vp)).toEqual({ x: 1000 - 54 - 8, y: 800 - 54 - 8 });
  });

  it("pins the pill to the top left when the viewport is smaller than it", () => {
    expect(clampPoint({ x: 30, y: 30 }, pill, { width: 40, height: 40, top: 0 })).toEqual({ x: 8, y: 8 });
  });

  it("keeps the same relative place when the window changes size", () => {
    const place = placeFromPoint({ x: 500, y: 450 }, pill, vp);
    const wide = pointFromPlace(place, pill, { width: 2000, height: 800, top: 100 });
    expect(wide.x).toBeGreaterThan(900);
    expect(wide.x).toBeLessThan(1100);
    expect(pointFromPlace({ fx: 1, fy: 1 }, pill, { width: 300, height: 400, top: 0 })).toEqual({ x: 300 - 54 - 8, y: 400 - 54 - 8 });
  });

  it("treats a small wobble as a click, not a drag", () => {
    expect(dragStarted(2, 3)).toBe(false);
    expect(dragStarted(6, 0)).toBe(true);
  });

  it("moves with the four arrows, further with Shift, and ignores other keys", () => {
    expect(nudgeForKey("ArrowLeft", false)).toEqual({ x: -16, y: 0 });
    expect(nudgeForKey("ArrowDown", true)).toEqual({ x: 0, y: 64 });
    expect(nudgeForKey("Enter", false)).toBeNull();
  });

  it("reads back only a position it wrote", () => {
    expect(parsePlace('{"fx":0.25,"fy":1}')).toEqual({ fx: 0.25, fy: 1 });
    expect(parsePlace('{"fx":2,"fy":0}')).toBeNull();
    expect(parsePlace("right")).toBeNull();
    expect(parsePlace(null)).toBeNull();
  });
});

describe("arrange", () => {
  const panel = { width: 286, height: 380 };

  it("opens the panel above a pill at the bottom left, lined up with its left edge", () => {
    expect(arrange({ x: 24, y: 730, ...pill }, panel, vp)).toMatchObject({ vertical: "above", left: 0 });
  });

  it("lines the panel up with the pill's right edge near the right side", () => {
    expect(arrange({ x: 930, y: 730, ...pill }, panel, vp)).toMatchObject({ vertical: "above", left: 54 - 286 });
  });

  it("opens the panel below when there is no room above", () => {
    expect(arrange({ x: 24, y: 110, ...pill }, panel, vp).vertical).toBe("below");
  });

  it("never lets the panel leave a narrow window", () => {
    const left = 168 + arrange({ x: 168, y: 700, ...pill }, { width: 296, height: 380 }, { width: 390, height: 800, top: 53 }).left;
    expect(left).toBeGreaterThanOrEqual(8);
    expect(left + 296).toBeLessThanOrEqual(390 - 8);
  });

  it("caps the panel at the room that is left and lets it scroll", () => {
    expect(arrange({ x: 24, y: 300, ...pill }, { width: 286, height: 900 }, { width: 1000, height: 420, top: 100 }).maxHeight).toBeLessThan(900);
  });
});
