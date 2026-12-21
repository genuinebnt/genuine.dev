import { describe, expect, it } from "vitest";
import { AWAY_AFTER_PX, stepChromeAway } from "./chromeAway";

describe("stepChromeAway", () => {
  it("keeps the header while the reader is still near the top", () => {
    expect(stepChromeAway("up", 0, AWAY_AFTER_PX - 10, 5000).away).toBe(false);
  });

  it("moves the header away on scrolling down past its own height", () => {
    expect(stepChromeAway("up", 300, 400, 5000).away).toBe(true);
  });

  it("brings the header back on the first scroll up", () => {
    expect(stepChromeAway("down", 900, 880, 5000).away).toBe(false);
  });

  it("ignores jitter so a held finger does not flicker the header", () => {
    expect(stepChromeAway("down", 900, 897, 5000).away).toBe(true);
  });

  it("shows the bars at the bottom of the page", () => {
    expect(stepChromeAway("down", 4900, 4996, 5000).away).toBe(false);
  });

  it("does not read the rubber-band at the bottom as a scroll up", () => {
    // The page overshoots to 5060, then settles back to 5000: held at the end, that is no movement at all.
    expect(stepChromeAway("down", 5060, 5000, 5000).direction).toBe("down");
  });

  it("does not read the rubber-band at the top as a scroll down", () => {
    expect(stepChromeAway("up", -50, 0, 5000).direction).toBe("up");
  });
});
