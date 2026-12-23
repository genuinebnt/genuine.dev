import { describe, expect, it } from "vitest";
import { wayFlown } from "./bridge";

const flown = (finished: number, series: number, posts: number) => wayFlown({ finished, series: { finished: series, posts } });

describe("the way a reader has come in the space scene", () => {
  it("goes one stop for each post and waits before the next world until a series is finished", () => {
    expect([0, 1, 3, 9].map((finished) => flown(finished, 0, 0))).toEqual([0, 1, 3, 3]);
  });

  it("reaches one world for each finished series, and never goes back when one is", () => {
    expect(flown(9, 1, 5)).toBe(7);
    expect(flown(5, 1, 5)).toBe(4);
  });

  it("ends at the last world", () => {
    expect(flown(90, 12, 60)).toBe(20);
  });
});
