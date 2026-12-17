import { describe, expect, it } from "vitest";
import { foldRegions, foldTarget, hiddenLines, unfoldFor } from "./fold";

const rust = [
  "impl Queue {",          // 1
  "    pub fn new() {",    // 2
  "        let a = 1;",    // 3
  "        let b = 2;",    // 4
  "    }",                 // 5
  "",                      // 6
  "    pub fn one() {",    // 7
  "        x();",          // 8
  "    }",                 // 9
  "}",                     // 10
].join("\n");

describe("foldRegions", () => {
  it("opens a region where the next line is indented deeper and keeps the closer visible", () => {
    expect(foldRegions(rust)).toEqual([
      { start: 1, end: 9 },
      { start: 2, end: 4 },
    ]);
  });

  it("needs two hidden lines at least", () => {
    expect(foldRegions("a {\n    b\n}")).toEqual([]);
  });

  it("ignores blank lines when finding the end and reads tabs as four spaces", () => {
    expect(foldRegions("def f():\n\tx = 1\n\n\ty = 2\n\nz = 3")).toEqual([{ start: 1, end: 4 }]);
  });
});

describe("hiddenLines and unfoldFor", () => {
  const regions = foldRegions(rust);
  it("hides the lines under each fold, nested folds included", () => {
    expect([...hiddenLines(regions, [2])]).toEqual([3, 4]);
    expect([...hiddenLines(regions, [1, 2])].sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("unfolds every fold that hides a wanted line", () => {
    expect(unfoldFor(regions, [1, 2], [3])).toEqual([]);
    expect(unfoldFor(regions, [2], [8])).toEqual([2]);
    expect(unfoldFor(regions, [1], [1])).toEqual([1]); // the opener itself stays visible
  });
});

describe("foldTarget", () => {
  const regions = [{ start: 1, end: 8 }, { start: 3, end: 5 }];

  it("folds the block that starts on the line, else the innermost one around it", () => {
    expect(foldTarget(regions, [], 3, "fold")).toBe(3);
    expect(foldTarget(regions, [], 4, "fold")).toBe(3);
    expect(foldTarget(regions, [], 7, "fold")).toBe(1);
    expect(foldTarget(regions, [], 9, "fold")).toBeNull();
  });

  it("does not fold what is already folded", () => {
    expect(foldTarget(regions, [3], 3, "fold")).toBe(1);
  });

  it("unfolds the closed block on the line, else the innermost closed one around it", () => {
    expect(foldTarget(regions, [1, 3], 3, "unfold")).toBe(3);
    expect(foldTarget(regions, [1], 4, "unfold")).toBe(1);
    expect(foldTarget(regions, [], 4, "unfold")).toBeNull();
  });
});
