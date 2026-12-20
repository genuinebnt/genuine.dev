import { describe, expect, it } from "vitest";
import { sectionMinutes } from "./sectionTimes";

describe("sectionMinutes", () => {
  it("shares the reading time out by words", () => {
    expect(sectionMinutes([300, 100, 100], 10)).toEqual([6, 2, 2]);
  });
  it("never shows 0 min for a short section", () => {
    expect(sectionMinutes([1000, 5], 8)).toEqual([8, 1]);
  });
  it("gives every section a minute when nothing could be measured", () => {
    expect(sectionMinutes([0, 0], 5)).toEqual([1, 1]);
  });
});
