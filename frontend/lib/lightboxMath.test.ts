import { describe, expect, it } from "vitest";
import { MAX_ZOOM, MIN_ZOOM, clampPan, liesOnItsSide, pictureCaption, readableZoom, stepPicture } from "./lightboxMath";

describe("stepPicture", () => {
  it("wraps from the last picture to the first and back", () => {
    expect(stepPicture(2, 1, 3)).toBe(0);
    expect(stepPicture(0, -1, 3)).toBe(2);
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
  it("never opens a drawing smaller than the page has it", () => {
    expect(readableZoom({ width: 640, height: 170 }, { width: 340, height: 90 }, 670)).toBeCloseTo(670 / 340);
  });
});

describe("liesOnItsSide", () => {
  const phone = { width: 402, height: 714 };
  it("turns a wide drawing on an upright phone, and nothing that fits or is tall", () => {
    expect(liesOnItsSide({ width: 670, height: 272 }, phone)).toBe(true);
    expect(liesOnItsSide({ width: 360, height: 200 }, phone)).toBe(false);
    expect(liesOnItsSide({ width: 640, height: 1100 }, phone)).toBe(false);
  });
  it("turns nothing on a phone that is held sideways already", () => {
    expect(liesOnItsSide({ width: 1200, height: 272 }, { width: 714, height: 402 })).toBe(false);
  });
});

describe("clampPan", () => {
  const stage = { width: 340, height: 700 };
  it("stops at the picture's edges, and holds still the direction in which all of it shows", () => {
    expect(clampPan({ x: 999, y: 50 }, 2, { width: 340, height: 100 }, stage)).toEqual({ x: 170, y: 0 });
    expect(clampPan({ x: -20, y: 0 }, 2, { width: 340, height: 100 }, stage)).toEqual({ x: -20, y: 0 });
  });
});
