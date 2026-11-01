import { describe, expect, it } from "vitest";
import { paragraphAt } from "./zen";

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
