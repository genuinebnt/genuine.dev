import { describe, expect, it } from "vitest";
import cases from "./explore.cases.generated.json";
import { evaluate, holdsAlong, positions, shown, type ExploreSpec, type Tree } from "./explore";

describe("the browser's formulas", () => {
  it.each(cases)("$formula gives the server's answer", ({ tree, values, shown: expected }) => {
    expect(shown(evaluate(tree as Tree, new Map(Object.entries(values))))).toBe(expected);
  });

  it("knows only the sliders and the listed operations", () => {
    expect(shown(evaluate("constructor", new Map()))).toBe("n/a");
    expect(shown(evaluate(["toString"], new Map()))).toBe("n/a");
  });
});

describe("sliders that follow one another", () => {
  const spec: ExploreSpec = {
    sliders: [
      { name: "N", min: 1, max: 7, step: 1, start: 5 },
      { name: "W", min: 1, max: "N", step: 1, start: 3 },
    ],
    dots: null,
    shows: [],
    says: [],
  };

  it("holds a slider inside a range an earlier one sets, and gives the reader's value back when the range widens", () => {
    const narrowed = positions(spec, new Map([["N", 2], ["W", 6]])).positions;
    const widened = positions(spec, new Map([["N", 7], ["W", 6]])).positions;

    expect([narrowed[1].max, narrowed[1].value]).toEqual([2, 2]);
    expect(widened[1].value).toBe(6);
  });
});

describe("the strip under a slider", () => {
  const quorum = (n: number): ExploreSpec => ({
    sliders: [
      { name: "N", min: 1, max: 7, step: 1, start: n },
      { name: "W", min: 1, max: "N", step: 1, start: 3 },
      { name: "R", min: 1, max: "N", step: 1, start: 3 },
    ],
    dots: null,
    shows: [],
    says: [{ when: [">", ["+", "R", "W"], "N"], yes: "yes", no: "no" }],
  });
  const strip = (wanted: Map<string, number>) => {
    const spec = quorum(5);
    return holdsAlong(spec, wanted, positions(spec, wanted).positions[1]);
  };

  it("covers the settings that hold, as the server's does at the start", () => {
    expect(strip(new Map())).toEqual([[37.5, 100]]);
  });

  it("follows the other sliders", () => {
    expect(strip(new Map([["R", 5]]))).toEqual([[0, 100]]);
    expect(strip(new Map([["R", 1]]))).toEqual([[87.5, 100]]);
  });
});
