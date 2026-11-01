import { describe, expect, it } from "vitest";
import { minutesLeft, paragraphAt, readProgress } from "./zen";

describe("readProgress", () => {
  it("counts a page too short to scroll as read", () => {
    expect(readProgress(0, 800, 900)).toBe(100);
  });

  it("is the share of the scrollable distance covered", () => {
    expect(readProgress(500, 2000, 1000)).toBe(50);
  });
});

describe("minutesLeft", () => {
  it("rounds up and never says zero before the end", () => {
    expect(minutesLeft(12, 50)).toBe(6);
    expect(minutesLeft(12, 99)).toBe(1);
    expect(minutesLeft(12, 100)).toBe(0);
  });
});

describe("paragraphAt", () => {
  it("picks the paragraph crossing the reading line", () => {
    const spans = [
      { top: 0, bottom: 300 },
      { top: 320, bottom: 500 },
      { top: 520, bottom: 900 },
    ];
    expect(paragraphAt(spans, 1000)).toBe(1);
  });

  it("falls back to the nearest one when the line sits in a gap", () => {
    expect(paragraphAt([{ top: 0, bottom: 400 }, { top: 460, bottom: 600 }], 1000)).toBe(0);
    expect(paragraphAt([], 1000)).toBe(-1);
  });
});
