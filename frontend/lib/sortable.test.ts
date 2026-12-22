import { describe, expect, it } from "vitest";
import { aside, edgeScroll, landing, moveEntry } from "./sortable";

// Three rows of 40 and a tall one of 80, 4 apart.
const rows = [
  { top: 0, bottom: 40 },
  { top: 44, bottom: 84 },
  { top: 88, bottom: 128 },
  { top: 132, bottom: 212 },
];

describe("landing", () => {
  it("stays until its edge is past the middle of the next row", () => {
    expect(landing(rows, 0, 20)).toBe(0);
    expect(landing(rows, 0, 25)).toBe(1);
  });

  it("goes up the same way, and never above the first place that is free", () => {
    expect(landing(rows, 2, -25)).toBe(1);
    expect(landing(rows, 2, -500)).toBe(0);
    expect(landing(rows, 2, -500, 1)).toBe(1);
  });

  it("stops at the last row", () => {
    expect(landing(rows, 1, 5000)).toBe(3);
  });
});

describe("aside", () => {
  it("closes the gap the row left and opens one where it lands", () => {
    expect([0, 1, 2, 3].map((index) => aside(rows, index, 0, 2))).toEqual([88, -44, -44, 0]);
    expect([0, 1, 2, 3].map((index) => aside(rows, index, 3, 1))).toEqual([0, 84, 84, -88]);
  });

  it("moves nothing when the row lands where it was", () => {
    expect([0, 1, 2, 3].map((index) => aside(rows, index, 2, 2))).toEqual([0, 0, 0, 0]);
  });
});

describe("moveEntry", () => {
  it("moves an entry to the front so it becomes the lead", () => {
    expect(moveEntry(["a", "b", "c"], 2, 0)).toEqual(["c", "a", "b"]);
  });

  it("returns the same list when the move is outside it", () => {
    const list = ["a", "b"];
    expect(moveEntry(list, 0, 2)).toBe(list);
    expect(moveEntry(list, 1, 1)).toBe(list);
  });
});

it("the page scrolls only near an edge, towards it", () => {
  expect(edgeScroll(400, 800)).toBe(0);
  expect(edgeScroll(0, 800)).toBe(-12);
  expect(edgeScroll(800, 800)).toBe(12);
});
