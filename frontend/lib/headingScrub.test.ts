import { describe, expect, it } from "vitest";
import { fractionOf, headingAtFraction } from "./headingScrub";

const tops = [0, 800, 2000, 3600];

describe("headingAtFraction", () => {
  it("shows the first heading at the top of the edge", () => {
    expect(headingAtFraction(0, tops, 4000, 80)).toBe(0);
  });

  it("moves down the outline as the finger moves down", () => {
    expect(headingAtFraction(0.25, tops, 4000, 80)).toBe(1);
    expect(headingAtFraction(0.5, tops, 4000, 80)).toBe(2);
    expect(headingAtFraction(1, tops, 4000, 80)).toBe(3);
  });

  it("holds the last heading however far past the edge the finger goes", () => {
    expect(headingAtFraction(1.4, tops, 4000, 80)).toBe(3);
  });
});

describe("fractionOf", () => {
  it("is the finger's height along the track, held between 0 and 1", () => {
    expect(fractionOf(150, 100, 200)).toBe(0.25);
    expect(fractionOf(50, 100, 200)).toBe(0);
    expect(fractionOf(500, 100, 200)).toBe(1);
  });
});
