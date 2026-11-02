import { describe, expect, it } from "vitest";
import { filterOptions, placeMenu, stepIndex, typeaheadIndex, type SelectOption } from "./select";

const options: SelectOption[] = [
  { value: "a", label: "Apple" },
  { value: "b", label: "Banana", detail: "yellow" },
  { value: "c", label: "Avocado" },
];

describe("filterOptions", () => {
  it("matches label or detail without case", () => {
    expect(filterOptions(options, "YEL").map((o) => o.value)).toEqual(["b"]);
  });
  it("returns everything for a blank query", () => {
    expect(filterOptions(options, "  ")).toHaveLength(3);
  });
});

describe("stepIndex", () => {
  it("stops at both ends instead of wrapping", () => {
    expect(stepIndex(2, 1, 3)).toBe(2);
    expect(stepIndex(0, -1, 3)).toBe(0);
  });
  it("has no highlight in an empty list", () => {
    expect(stepIndex(0, 1, 0)).toBe(-1);
  });
});

describe("typeaheadIndex", () => {
  it("cycles through options sharing a first letter when the same key repeats", () => {
    expect(typeaheadIndex(options, "a", 0)).toBe(2);
    expect(typeaheadIndex(options, "a", 2)).toBe(0);
  });
  it("narrows on a longer buffer", () => {
    expect(typeaheadIndex(options, "av", 0)).toBe(2);
  });
  it("finds nothing for an unknown prefix", () => {
    expect(typeaheadIndex(options, "z", 0)).toBe(-1);
  });
});

describe("placeMenu", () => {
  const viewport = { width: 1000, height: 600 };
  it("opens below when there is room", () => {
    const placed = placeMenu({ trigger: { top: 100, bottom: 140, left: 50, width: 200 }, viewport, naturalHeight: 200 });
    expect(placed.flipped).toBe(false);
    expect(placed.top).toBe(146);
  });
  it("flips above when below is too short and above is roomier", () => {
    const placed = placeMenu({ trigger: { top: 480, bottom: 520, left: 50, width: 200 }, viewport, naturalHeight: 250 });
    expect(placed.flipped).toBe(true);
    expect(placed.top + placed.maxHeight).toBe(474);
  });
  it("keeps the menu inside the right edge", () => {
    const placed = placeMenu({ trigger: { top: 100, bottom: 140, left: 900, width: 100 }, viewport, naturalHeight: 100, minWidth: 220 });
    expect(placed.left + placed.width).toBeLessThanOrEqual(992);
  });
});
