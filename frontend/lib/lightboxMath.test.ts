import { describe, expect, it } from "vitest";
import { MAX_ZOOM, MIN_ZOOM, clampPan, pictureCaption, pinchZoom, readableZoom, stepPicture } from "./lightboxMath";

describe("stepPicture", () => {
  it("wraps from the last picture to the first and back", () => {
    expect(stepPicture(2, 1, 3)).toBe(0);
    expect(stepPicture(0, -1, 3)).toBe(2);
  });
});

describe("pinchZoom", () => {
  it("scales with the gap between fingers and stays within the limits", () => {
    expect(pinchZoom(1, 100, 200)).toBe(2);
    expect(pinchZoom(1, 100, 10)).toBe(MIN_ZOOM);
    expect(pinchZoom(4, 100, 400)).toBe(MAX_ZOOM);
  });
});

describe("pictureCaption", () => {
  it("prefers the figure caption over the alt text", () => {
    expect(pictureCaption(" The queue ", "alt")).toBe("The queue");
    expect(pictureCaption("", "alt")).toBe("alt");
    expect(pictureCaption(null, undefined)).toBe("");
  });
});

describe("readableZoom", () => {
  it("opens a wide diagram large enough to read and leaves one that fits alone", () => {
    expect(readableZoom({ width: 640, height: 170 }, { width: 340, height: 90 })).toBeCloseTo(1.6);
    expect(readableZoom({ width: 300, height: 200 }, { width: 300, height: 200 })).toBe(MIN_ZOOM);
    expect(readableZoom({ width: 9000, height: 100 }, { width: 340, height: 4 })).toBe(MAX_ZOOM);
  });
});

describe("clampPan", () => {
  const stage = { width: 340, height: 700 };
  it("stops at the picture's edges, and holds still the direction in which all of it shows", () => {
    expect(clampPan({ x: 999, y: 50 }, 2, { width: 340, height: 100 }, stage)).toEqual({ x: 170, y: 0 });
    expect(clampPan({ x: -20, y: 0 }, 2, { width: 340, height: 100 }, stage)).toEqual({ x: -20, y: 0 });
  });
});
