import { describe, expect, it } from "vitest";
import { moonAge, moonPath } from "./moon";

describe("moonAge", () => {
  it("is full, new and half on nights they are known for", () => {
    expect(moonAge(Date.UTC(2026, 11, 24, 1, 28))).toBe(0.5);
    // The total eclipse of the sun of 12 August 2026.
    expect(Math.cos(2 * Math.PI * moonAge(Date.UTC(2026, 7, 12, 17, 37)))).toBeCloseTo(1, 1);
    expect(moonAge(Date.UTC(2026, 11, 17, 5, 43))).toBeCloseTo(0.25, 1);
  });

  it("works before the new moon it counts from", () => {
    expect(moonAge(Date.UTC(1969, 6, 20))).toBeCloseTo(0.2, 1);
  });
});

describe("moonPath", () => {
  it("lights the right half as it grows and the left half as it shrinks", () => {
    expect(moonPath(0.25)).toBe("M8 2A6 6 0 0 1 8 14A0.00 6 0 0 0 8 2Z");
    expect(moonPath(0.75)).toContain("M8 2A6 6 0 0 0 8 14");
  });

  it("never draws an empty moon", () => {
    expect(moonPath(0)).toBe(moonPath(0.012));
  });
});
