import { describe, expect, it } from "vitest";
import { MAX_ZOOM, MIN_ZOOM, pictureCaption, pinchZoom, stepPicture } from "./lightboxMath";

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
