import { describe, expect, it } from "vitest";
import { focusFromTap, nudgeFocus, objectPosition, parseCoverFocus, visibleWindow } from "./focus";

describe("cover focal point", () => {
  it("turns a tap into whole percentages of the image", () => {
    const frame = { left: 100, top: 50, width: 400, height: 200 };
    expect(focusFromTap(frame, 300, 100)).toEqual({ x: 50, y: 25 });
  });

  it("keeps a tap that lands past the edge inside the image", () => {
    const frame = { left: 0, top: 0, width: 100, height: 100 };
    expect(focusFromTap(frame, -20, 180)).toEqual({ x: 0, y: 100 });
  });

  it("keeps a nudged point inside the image", () => {
    expect(nudgeFocus({ x: 98, y: 1 }, 5, -5)).toEqual({ x: 100, y: 0 });
  });

  it("reads a stored point and refuses anything that is not two numbers", () => {
    expect(parseCoverFocus({ x: 62.4, y: 41.6 })).toEqual({ x: 62, y: 42 });
    expect(parseCoverFocus({ x: 140, y: -3 })).toEqual({ x: 100, y: 0 });
    expect(parseCoverFocus({ x: "62", y: 40 })).toBeNull();
    expect(parseCoverFocus(null)).toBeNull();
    expect(parseCoverFocus({ x: Number.NaN, y: 1 })).toBeNull();
  });

  it("writes the point as object-position and centres without one", () => {
    expect(objectPosition({ x: 62, y: 42 })).toBe("62% 42%");
    expect(objectPosition(null)).toBe("50% 50%");
  });

  it("shows a 1:1 crop of a wide image from the focal point's side", () => {
    // 2:1 image, square frame: half the width is visible; at x=100% the crop sits on the right edge.
    expect(visibleWindow(2, 1, { x: 100, y: 50 })).toEqual({ left: 0.5, top: 0, width: 0.5, height: 1 });
    expect(visibleWindow(2, 1, { x: 0, y: 50 }).left).toBe(0);
  });

  it("shows a wide crop of a tall image from the focal point's height", () => {
    // 1:2 image, square frame: half the height is visible.
    const window = visibleWindow(0.5, 1, { x: 50, y: 100 });
    expect(window).toEqual({ left: 0, top: 0.5, width: 1, height: 0.5 });
  });
});
