import { describe, expect, it } from "vitest";
import { inRanges, parseRanges, rangesLabel, toggleLines } from "./ranges";

describe("parseRanges", () => {
  it("reads single lines and ranges", () => {
    expect(parseRanges("4-7,12")).toEqual([[4, 7], [12, 12]]);
    expect(parseRanges(" 3 - 5 ")).toEqual([[3, 5]]);
  });

  it("rejects a spec with any bad part, so a typo never lights half a step", () => {
    for (const bad of ["", "0", "7-4", "a", "4-", "1,,2", "1-2-3"]) expect(parseRanges(bad)).toBeNull();
  });
});

describe("labels", () => {
  it("joins ranges with an en dash and a comma", () => {
    expect(rangesLabel([[4, 7], [12, 12]])).toBe("4–7, 12");
  });
  it("finds a line in any range", () => {
    expect(inRanges(12, [[4, 7], [12, 12]])).toBe(true);
    expect(inRanges(8, [[4, 7], [12, 12]])).toBe(false);
  });
});

describe("toggleLines", () => {
  it("lights dark lines and merges with a neighbour", () => {
    expect(toggleLines([[2, 3]], 4, 5)).toEqual([[2, 5]]);
    expect(toggleLines([], 7, 7)).toEqual([[7, 7]]);
  });
  it("lights the rest when only some were lit, and darkens when all were", () => {
    expect(toggleLines([[2, 3]], 3, 4)).toEqual([[2, 4]]);
    expect(toggleLines([[2, 6]], 3, 4)).toEqual([[2, 2], [5, 6]]);
    expect(toggleLines([[2, 3]], 2, 3)).toEqual([]);
  });
});
