import { describe, expect, it } from "vitest";
import { altIsMissing, BLOCK_ACTION_LABELS, isIdentity, sortOrder, variantsOf } from "./blockActions";

describe("sortOrder", () => {
  const rows = [["Mutex", "10"], ["MS queue", "9"], ["Spin", ""], ["Ring", "100"]];

  it.each([
    ["numbers sort as numbers, ascending, empty last", 1, "ascending", [1, 0, 3, 2]],
    ["numbers sort as numbers, descending, empty still last", 1, "descending", [3, 0, 1, 2]],
    ["text sorts ignoring case, ascending", 0, "ascending", [1, 0, 3, 2]],
    ["text descending", 0, "descending", [2, 3, 0, 1]],
  ] as const)("%s", (_name, column, direction, expected) => {
    expect(sortOrder(rows, column, direction)).toEqual(expected);
  });

  it("keeps equal cells in their own order", () => {
    expect(sortOrder([["b", "x"], ["a", "x"], ["c", "x"]], 1, "ascending")).toEqual([0, 1, 2]);
  });

  it("treats a missing cell as empty", () => {
    expect(sortOrder([["a"], ["b", "1"]], 1, "ascending")).toEqual([1, 0]);
  });

  it("reads currency and thousands separators as numbers", () => {
    expect(sortOrder([["$1,200"], ["$900"]], 0, "ascending")).toEqual([1, 0]);
  });
});

describe("isIdentity", () => {
  it("is true only for the original order", () => {
    expect(isIdentity([0, 1, 2])).toBe(true);
    expect(isIdentity([1, 0, 2])).toBe(false);
    expect(isIdentity([])).toBe(true);
  });
});

describe("what each block kind offers", () => {
  it("matches the board's buttons", () => {
    expect(BLOCK_ACTION_LABELS.image).toEqual(["Alt text", "Caption", "Describe for a screen reader"]);
    expect(BLOCK_ACTION_LABELS.table).toEqual(["Summarise", "Add a column", "Sort", "Turn into"]);
    expect(BLOCK_ACTION_LABELS.directive).toEqual(["Change variant", "Turn into", "Fix its arguments"]);
  });

  it("offers variants for a callout and none for other blocks", () => {
    expect(variantsOf("callout")).toContain("warn");
    expect(variantsOf("aside")).toEqual([]);
    expect(variantsOf("directive")).toEqual([]);
  });

  it("counts blank alt text as missing", () => {
    expect([altIsMissing(undefined), altIsMissing("  "), altIsMissing("A chart")]).toEqual([true, true, false]);
  });
});
