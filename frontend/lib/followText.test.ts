import { describe, expect, it } from "vitest";
import { placeOnArrows } from "./flowDot";
import { readStep } from "./followText";

describe("readStep", () => {
  it("is the last paragraph to have reached the line", () => {
    expect(readStep([-300, 120, 480, 900], 500)).toBe(2);
  });

  it("is the first one before any has, so the drawing is lit from the start", () => {
    expect(readStep([700, 900], 500)).toBe(0);
  });
});

describe("placeOnArrows", () => {
  it("goes along each arrow in turn, half way through it at half its time", () => {
    expect(placeOnArrows([100, 40], 0.25)).toEqual({ arrow: 0, at: 50 });
    expect(placeOnArrows([100, 40], 0.75)).toEqual({ arrow: 1, at: 20 });
  });

  it("ends at the end of the last one, however late the frame comes", () => {
    expect(placeOnArrows([100, 40], 1.3)).toEqual({ arrow: 1, at: 40 });
  });
});
