import { describe, expect, it } from "vitest";
import { filterOptions, placeMenu, placeTip, stepIndex, typeaheadIndex, type SelectOption } from "./select";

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
    const placed = placeMenu({ trigger: { top: 100, bottom: 140, left: 50, width: 200 }, viewport, heightAt: () => 200 });
    expect(placed.flipped).toBe(false);
    expect(placed.top).toBe(146);
  });
  it("flips above when below is too short and above is roomier", () => {
    const placed = placeMenu({ trigger: { top: 480, bottom: 520, left: 50, width: 200 }, viewport, heightAt: () => 250 });
    expect(placed.flipped).toBe(true);
    expect(placed.top + placed.maxHeight).toBe(474);
  });
  it("stays above its trigger while it fits there, though a scroll made room below", () => {
    const place = (top: number, flippedNow: boolean) => placeMenu({ trigger: { top, bottom: top + 40, left: 50, width: 200 }, viewport, heightAt: () => 250, flippedNow });
    expect(place(290, false).flipped).toBe(false);
    expect(place(290, true).flipped).toBe(true);
    expect(place(200, true).flipped).toBe(false);
  });
  it("gives a long list, which scrolls inside itself, the side with room for what it shows", () => {
    const place = (top: number, flippedNow: boolean) => placeMenu({ trigger: { top, bottom: top + 40, left: 50, width: 200 }, viewport: { width: 1000, height: 900 }, heightAt: () => 1200, flippedNow });
    expect(place(480, false).flipped).toBe(false);
    expect(place(560, false).flipped).toBe(true);
    expect(place(400, true).flipped).toBe(true);
  });
  it("keeps the menu inside the right edge", () => {
    const placed = placeMenu({ trigger: { top: 100, bottom: 140, left: 900, width: 100 }, viewport, heightAt: () => 100, minWidth: 220 });
    expect(placed.left + placed.width).toBeLessThanOrEqual(992);
  });
});

describe("placeTip", () => {
  const viewport = { width: 800, height: 600 };
  const tip = { width: 120, height: 30 };
  it("sits above and centred on its target", () => {
    const placed = placeTip({ target: { top: 300, bottom: 320, left: 200, width: 40 }, tip, viewport });
    expect(placed).toEqual({ top: 262, left: 160, flipped: false });
  });
  it("drops below near the top edge", () => {
    const placed = placeTip({ target: { top: 10, bottom: 30, left: 200, width: 40 }, tip, viewport });
    expect(placed.flipped).toBe(true);
    expect(placed.top).toBe(38);
  });
  it("stays inside the left edge", () => {
    expect(placeTip({ target: { top: 300, bottom: 320, left: 0, width: 10 }, tip, viewport }).left).toBe(8);
  });
});
