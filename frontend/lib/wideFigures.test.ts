import { describe, expect, it } from "vitest";
import { needsRoom, wideSpan } from "./wideFigures";

describe("wideSpan", () => {
  it("reaches left to the frame's edge and takes its full width", () => {
    expect(wideSpan({ left: 100, width: 1200 }, { left: 380, width: 720 })).toEqual({ marginLeft: -280, width: 1200 });
  });

  it("does nothing when the column already fills the frame", () => {
    expect(wideSpan({ left: 100, width: 720 }, { left: 100, width: 720 })).toBeNull();
  });
});

describe("needsRoom", () => {
  it("is true only for content that overflows its column", () => {
    expect(needsRoom(900, 720)).toBe(true);
    expect(needsRoom(720, 720)).toBe(false);
  });
});
